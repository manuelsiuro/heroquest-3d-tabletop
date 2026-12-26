// The map of Harrow Vale: a carved and painted land on the table, with its woods, houses and stones,
// cloud over what the company has not seen, and the company's own figures walking its roads. A canvas
// and a renderer of its own; the screen (ui/screens/Vale.tsx) lays names and panels over it.

import * as THREE from 'three';
import { PLACE_IDS, PLACES, TRACKS, type PlaceId } from '../../content/world/places';
import { HERO_ORDER, type HeroClass, type SceneryKind } from '../../engine/types';
import { rng, smooth01, smoothstep, vnoise } from '../../lib/math';
import { atHour, BIOME_DEFS } from '../biomes';
import { mergePlain, plain } from '../geometry';
import { disposeMaterials, setAnisotropy, woodMaterial } from '../materials';
import { building, BUILDING_MATS, type BuildingMat } from '../models/buildings';
import { createHeroRig, loadFigures, releaseFigures } from '../models';
import { ruin, RUIN_KINDS, type RuinKind } from '../models/ruins';
import { boulder, lumpy, paintedMaterial, TREES, type TreeKind } from '../models/nature';
import type { Quality, Rig } from '../types';
import { cityAt, CLEFT, inField, LAKE, lakeMesh, landMeshes, paintLand, riverMesh, roadLine, SHEET, surveyLand, toWorld, type Land, UNIT, woodAt, type Pt } from './land';

/** What the map shows. */
export interface ValeView {
  at: PlaceId;
  seen: readonly PlaceId[];
  /** 0 morning … 3 night. */
  watch: number;
  /** The old beacon burns. */
  beacon: boolean;
  /** The campaign's chapters won: their ruins have changed. */
  won: readonly string[];
  /** The way to the chosen place, as the places it goes through. */
  way: readonly PlaceId[];
  /** Stopped half way to this place: somebody bars the road. */
  barred?: PlaceId;
}

export interface ValeMap {
  show(v: ValeView): void;
  /** The company walks a road: all of it, or half way to where somebody waits. */
  walk(from: PlaceId, to: PlaceId, half: boolean): Promise<void>;
  /** Brings a place to the middle of the free part of the view. */
  focus(p: PlaceId): void;
  /** Pixels of the view covered by panels, right and bottom. */
  inset(right: number, bottom: number): void;
  resize(): void;
  setReducedMotion(v: boolean): void;
  dispose(): void;
}

export interface ValeMapOptions {
  quality: Quality;
  reducedMotion: boolean;
  onPick(p: PlaceId): void;
  /** Where a place's name goes on screen, at each change of the view. */
  onLabel(p: PlaceId, x: number, y: number): void;
}

/** Trees, houses and stones share one scale; the company are large pieces on a small world. */
const SMALL = 0.17;
const PIECE = 0.44;
const FOOT = -0.75;
const PITCH = 0.92;
const DIST = { min: 4.5, start: 9.5, max: 17 };
/** Tiles the company sees round the places and roads it knows. */
const SIGHT = 7.5;
const PACE = 7;
const TREE_STEP: Record<Quality, number> = { high: 1, medium: 1.3, low: 1.75 };

/** When a thing stands there: always, until a chapter is won (`ashgate`), or from then on (`!ashgate`). */
type Phase = string;
type Put = (kind: SceneryKind | RuinKind, x: number, y: number, o?: { w?: number; h?: number; turn?: number; scale?: number; lift?: number; when?: Phase }) => void;

/** What stands at each place. */
function placeThings(put: Put) {
  const at = (p: PlaceId, dx: number, dy: number): Pt => [PLACES[p].x + dx, PLACES[p].y + dy];
  const V = (kind: SceneryKind, dx: number, dy: number, o?: Parameters<Put>[3]) => put(kind, ...at('alderwick', dx, dy), o);
  V('chapel', -0.4, -4, { w: 4, h: 4 });
  V('inn', -4, -0.9, { w: 5, h: 3, turn: 0.5 });
  V('smithy', 3.9, -1.6, { w: 4, h: 3, turn: -0.6 });
  const homes: Array<[number, number, number]> = [[-3.6, -3.6, 0.5], [3.2, -4.4, -0.35], [-4.6, 2, 1.2], [4.8, 1.4, -1.3], [2.8, 4.2, 2.9], [-2.4, 4.4, 3.4], [6.6, -3.2, -0.8], [-6.8, -2.6, 0.9]];
  homes.forEach(([dx, dy, turn]) => V('cottage', dx, dy, { w: 3, h: 3, turn }));
  V('cart', 1.7, 2.6, { turn: 0.7 });
  put('inn', ...at('mill', 1.9, -1.9), { w: 4, h: 3, turn: 0.4 });
  put('cart', ...at('mill', -1.6, -1), { turn: 2 });
  for (const [dx, dy] of [[-2, -1.6], [1.6, -2], [0.2, -3.2]]) put('kiln', ...at('burners', dx, dy), { w: 2, h: 2, scale: 1.7 });
  put('cottage', ...at('burners', -3.4, 0.8), { w: 3, h: 3, turn: 1.1 });
  put('chapel', ...at('shrine', 1.7, -1.5), { w: 4, h: 4, scale: 0.75, turn: -0.4 });
  put('cairn', ...at('shrine', -1.5, -1), { scale: 1.8 });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 9) * Math.PI * 2;
    put('menhir', ...at('sisters', Math.cos(a) * 2.6, Math.sin(a) * 2.6), { scale: 1.9, turn: a });
  }
  for (const s of [-1, 1]) put('menhir', ...at('barrow', s * 0.62, -1.35), { scale: 1, turn: s });
  put('tent', ...at('pass', 2, -1.6), { w: 2, h: 2, scale: 1.6, turn: -0.5 });
  put('tent', ...at('pass', -2, -1.8), { w: 2, h: 2, scale: 1.3, turn: 0.7 });
  put('beacon', ...at('crown', 0, -1.7), { w: 2, h: 2, scale: 2.1 });
  for (const s of [-1, 1]) put('menhir', ...at('crown', s * 2.4, -0.6), { scale: 1.7, turn: s });

  // ---- Varnhold
  put('tower', ...at('ashgate', 0.9, -2.2), { scale: 1.25 });
  for (const [dx, dy, turn] of [[3.1, -2.6, -0.2], [-1.6, -2.5, 0.12]]) put('wall', ...at('ashgate', dx, dy), { turn });
  put('crypt', ...at('lanterns', 0, -2.4), { scale: 1.1 });
  for (const s of [-1, 1]) {
    put('lamp', ...at('lanterns', s * 1.5, -1.3), { scale: 1.3 });
    put('lampFire', ...at('lanterns', s * 1.5, -1.3), { scale: 1.3, when: 'lanterns' });
  }
  put('shell', ...at('bellfield', 1.5, -2.9), { w: 4, h: 3, scale: 1.25, turn: 0.15 });
  put('bell', ...at('bellfield', 4.5, -2.2), { scale: 1.2, turn: -0.3 });
  for (let i = 0; i < 11; i++) put('grave', ...at('bellfield', 1.7 + (i % 4) * 0.8, 1.7 + Math.floor(i / 4) * 1.1), { turn: Math.sin(i * 5) * 0.3 });
  put('pithead', ...at('cartographer', 0.3, -2.4), { scale: 1.3, turn: 0.3 });
  put('tent', ...at('cartographer', -2, -1.2), { w: 2, h: 2, scale: 1.4, turn: 0.8, when: 'cartographer' });
  put('cart', ...at('cartographer', 2.2, -1), { turn: 0.4 });
  put('forge', ...at('cinders', 0, -2.9), { scale: 1.25 });
  put('forgeFire', ...at('cinders', 0, -2.9), { scale: 1.25, when: 'cinders' });
  for (const [dx, dy, turn] of [[-1.4, 3.6, 0.4], [1.6, 4.6, -0.7], [3.8, 5.2, 1.2], [0.6, 7.2, 0.1], [3.2, 7.6, 2], [-0.8, 5.8, 1.5]]) put('drowned', ...at('sunken', dx, dy), { turn, scale: 1.1 });
  put('archive', ...at('archive', 0, -2.7), { scale: 1.2 });
  put('hall', ...at('fallinghall', 0, -3), { scale: 1.3, when: 'fallinghall' });
  put('rubble', ...at('fallinghall', 0, -3), { scale: 1.3, when: '!fallinghall' });
  put('citadel', ...at('throne', 0, -3.6), { scale: 1.5 });
  put('citadelFire', ...at('throne', 0, -3.6), { scale: 1.5, when: 'throne' });
}

/** The dead city's houses, where its streets and ruins leave room, and what is left of its wall on the side of the vale. */
function cityThings(put: Put, land: Land) {
  const r = rng(909);
  const free = (x: number, y: number, room: number) => land.road(x, y) > room && land.place(x, y) > 3.8 && land.river(x, y) > 1 && land.cleft(x, y) > 1.8;
  // blocks of houses close together, with open ground between
  for (let y = 26; y < 66; y += 2.35)
    for (let x = 92; x < 134; x += 2.6) {
      const [px, py] = [x + r() * 0.7, y + r() * 0.6];
      const [w, size, turn, some] = [r() < 0.35 ? 4 : 3, 0.68 + r() * 0.3, Math.floor(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.16, r()];
      const built = smoothstep(0.24, 0.42, vnoise(px * 0.16, py * 0.16, 77));
      if (some < 0.95 * built * cityAt(px, py) && free(px, py, 1.2)) put('shell', px, py, { w, h: 3, scale: size, turn });
    }
  for (let y = 33; y < 57; y += 1.75) {
    const x = 92.4 - Math.sin(((y - 33) / 24) * Math.PI) * 1.6;
    if (r() < 0.8 && free(x, y, 1.1)) put('wall', x, y, { turn: Math.PI / 2 + (r() - 0.5) * 0.15 });
  }
}

const isRuin = (kind: SceneryKind | RuinKind): kind is RuinKind => (RUIN_KINDS as readonly string[]).includes(kind);

/** A tuft of cotton wool, about 1 across the middle: a few round lumps, smooth, open below (nobody sees there). */
function cottonBall(fine: boolean): THREE.BufferGeometry {
  const r = rng(31);
  const lumps = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = i * 1.05;
    const s = i ? 0.42 + r() * 0.2 : 0.72;
    return new THREE.SphereGeometry(s, fine ? 10 : 8, fine ? 5 : 4, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(i ? Math.cos(a) * 0.62 : 0, i ? r() * 0.18 : 0.16, i ? Math.sin(a) * 0.62 : 0);
  });
  return mergePlain(lumps).scale(1, 0.72, 1);
}

export function createValeMap(canvas: HTMLCanvasElement, o: ValeMapOptions): ValeMap {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = o.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the shadows are drawn again only when something moved
  renderer.shadowMap.autoUpdate = false;
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 60);
  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  let reduced = o.reducedMotion;

  // ---------------------------------------------------------------- the land on its table
  const land = surveyLand();
  const ground = (x: number, y: number, lift = 0) => {
    const [wx, wz] = toWorld(x, y);
    return new THREE.Vector3(wx, land.height(x, y) + lift, wz);
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const it = new THREE.Mesh(own(g), m);
    it.castShadow = cast;
    it.receiveShadow = true;
    scene.add(it);
    return it;
  };
  const { top, edge } = landMeshes(land, FOOT);
  mesh(top, own(new THREE.MeshStandardMaterial({ map: own(paintLand(land, o.quality === 'high' ? 2 : 1)), roughness: 0.96, flatShading: true })), true);
  mesh(edge, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
  mesh(riverMesh(land), own(new THREE.MeshStandardMaterial({ color: '#4d7884', roughness: 0.16, metalness: 0.1, side: THREE.DoubleSide })));
  mesh(lakeMesh(land), own(new THREE.MeshStandardMaterial({ color: '#2c3f42', roughness: 0.12, metalness: 0.15 })));
  const [W, H] = [SHEET.w * UNIT, SHEET.h * UNIT];
  const wood = woodMaterial('dark');
  const planks = mesh(new THREE.PlaneGeometry(80, 60).rotateX(-Math.PI / 2).translate(0, FOOT - 0.16, 0), wood);
  const uv = planks.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 12);
  const beam = (w: number, d: number, x: number, z: number) => new THREE.BoxGeometry(w, 0.34, d).translate(x, FOOT + 0.01, z);
  mesh(mergePlain([beam(W + 0.7, 0.35, 0, H / 2 + 0.17), beam(W + 0.7, 0.35, 0, -H / 2 - 0.17), beam(0.35, H, W / 2 + 0.17, 0), beam(0.35, H, -W / 2 - 0.17, 0)]), woodMaterial('red'), true);

  // ---------------------------------------------------------------- what grows, what was built
  const painted = own(paintedMaterial());
  const tmp = new THREE.Object3D();
  /** Things sorted into strips of the sheet, so that those out of view are not drawn. */
  const columns = <T extends { x: number }>(list: readonly T[]): T[][] => {
    const out: T[][] = Array.from({ length: 6 }, () => []);
    for (const p of list) out[Math.min(5, Math.floor((p.x / SHEET.w) * 6))].push(p);
    return out.filter((l) => l.length);
  };
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, spots: Array<{ x: number; y: number; s: number; turn: number; tone: number }>, cast = true) => {
    if (!spots.length) return;
    own(g);
    const c = new THREE.Color();
    for (const part of columns(spots)) {
      const it = own(new THREE.InstancedMesh(g, m, part.length));
      part.forEach((p, i) => {
        tmp.position.copy(ground(p.x, p.y, -0.01));
        tmp.rotation.set(0, p.turn, 0);
        tmp.scale.setScalar(p.s);
        tmp.updateMatrix();
        it.setMatrixAt(i, tmp.matrix);
        it.setColorAt(i, c.setScalar(p.tone));
      });
      it.castShadow = cast;
      it.receiveShadow = true;
      scene.add(it);
    }
  };
  {
    const r = rng(1207);
    const step = TREE_STEP[o.quality];
    const spots: Record<TreeKind, Parameters<typeof inst>[2]> = { spruce: [], oak: [], birch: [], bare: [] };
    for (let y = 0.6; y < SHEET.h - 0.4; y += step)
      for (let x = 0.6; x < SHEET.w - 0.4; x += step) {
        const [px, py] = [Math.min(SHEET.w - 0.5, x + r() * step * 0.9), Math.min(SHEET.h - 0.5, y + r() * step * 0.9)];
        const pick = r();
        const [size, turn, tone] = [0.8 + r() * 0.5, r() * 6.3, 0.85 + r() * 0.3];
        // a lone tree stands in the meadows here and there
        const lone = pick < 0.012 && land.road(px, py) > 1 && land.place(px, py) > 3.5 && land.river(px, py) > 1 && land.mountain(px, py) < 0.4 && cityAt(px, py) < 0.4 && !inField(px, py);
        if (!lone && r() > woodAt(land, px, py) * 0.85) continue;
        const cold = smoothstep(0.02, 0.2, land.mountain(px, py)) + smoothstep(30, 12, py) * smoothstep(48, 30, px) * 0.9;
        const kind: TreeKind = pick * 50 % 1 < cold ? 'spruce' : pick * 90 % 1 < 0.05 ? 'bare' : pick * 70 % 1 < 0.22 ? 'birch' : 'oak';
        spots[kind].push({ x: px, y: py, s: SMALL * size * (step > 1 ? 1.12 : 1), turn, tone });
      }
    // the gallows oak, older and wider than any
    const { x, y } = PLACES.oak;
    spots.oak.push({ x: x - 0.4, y: y - 1.5, s: SMALL * 3.2, turn: 1, tone: 0.92 });
    for (const kind of Object.keys(spots) as TreeKind[]) inst(TREES[kind](7), painted, spots[kind]);
    const rocks: Parameters<typeof inst>[2] = [];
    for (let n = 0; n < 570; n++) {
      const [px, py] = [r() * SHEET.w, r() * SHEET.h];
      if (r() > smoothstep(0.12, 0.5, land.mountain(px, py)) + 0.04 || land.road(px, py) < 0.8 || land.place(px, py) < 2 || cityAt(px, py) > 0.5 || land.cleft(px, py) < 1.2) continue;
      rocks.push({ x: px, y: py, s: 0.18 + r() * 0.42, turn: r() * 6, tone: 0.8 + r() * 0.35 });
    }
    inst(boulder(5, '#8d877b', '#5a554c'), painted, rocks);
  }
  const mats = new Map<BuildingMat, THREE.MeshStandardMaterial>();
  const smokeAt: Array<{ p: THREE.Vector3; when: Phase }> = [];
  /** Meshes that stand only before or after a chapter is won. */
  const phased: Array<{ it: THREE.Mesh; when: Phase }> = [];
  let chapters: readonly string[] = [];
  const stands = (when: Phase) => !when || (when[0] === '!' ? chapters.includes(when.slice(1)) : !chapters.includes(when));
  {
    const stages = new Map<Phase, Map<BuildingMat, THREE.BufferGeometry[]>>([['', new Map()]]);
    let seed = 3;
    const put: Put = (kind, x, y, { w = 1, h = 1, turn = 0, scale = 1, lift = 0, when = '' } = {}) => {
      const b = isRuin(kind) ? ruin(kind, w, h, seed++) : building({ kind, w, h }, seed++);
      if (!stages.has(when)) stages.set(when, new Map());
      const parts = stages.get(when)!;
      tmp.position.copy(ground(x, y, lift - 0.012));
      tmp.rotation.set(0, turn, 0);
      tmp.scale.setScalar(SMALL * scale);
      tmp.updateMatrix();
      for (const [m, g] of b.parts) {
        g.applyMatrix4(tmp.matrix);
        const l = parts.get(m);
        if (l) l.push(g);
        else parts.set(m, [g]);
      }
      for (const p of b.smoke) smokeAt.push({ p: new THREE.Vector3(...p).applyMatrix4(tmp.matrix), when });
    };
    placeThings(put);
    cityThings(put, land);
    // plank bridges where roads cross the river
    for (const br of land.bridges) {
      tmp.position.copy(ground(...br.at)).setY(br.y + 0.075);
      tmp.rotation.set(0, br.turn, 0);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      const deck = [new THREE.BoxGeometry(0.72, 0.03, 0.2), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.72, 0.05, 0.02).translate(0, 0.045, s * 0.1))];
      stages.get('')!.get('plank')!.push(...deck.map((g) => plain(g, tmp.matrix)));
    }
    // rope bridges over the miners' cleft
    for (const n of [10, 21, 32]) {
      const [x, y] = CLEFT[n];
      const side = (dy: number) => ground(x, y + dy, 0.03);
      const [a, b] = [side(-1.35), side(1.35)];
      tmp.position.copy(a).lerp(b, 0.5);
      tmp.scale.setScalar(1);
      tmp.lookAt(b);
      tmp.updateMatrix();
      const len = a.distanceTo(b);
      const deck = [new THREE.BoxGeometry(0.09, 0.015, len), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.012, 0.012, len).translate(s * 0.05, 0.07, 0)), ...[-1, 1].flatMap((s) => [-1, 1].map((e) => new THREE.BoxGeometry(0.02, 0.14, 0.02).translate(s * 0.05, 0.03, (e * len) / 2)))];
      stages.get('')!.get('timber')!.push(...deck.map((g) => plain(g, tmp.matrix)));
    }
    for (const [when, parts] of stages)
      for (const [m, list] of parts) {
        if (!mats.has(m)) mats.set(m, own(BUILDING_MATS[m]().clone()));
        const it = mesh(mergePlain(list), mats.get(m)!, m !== 'window' && m !== 'fire');
        if (when) phased.push({ it, when });
        list.forEach((g) => g.dispose());
      }
    // the thane's mound, green, with a dark door
    const { x, y } = PLACES.barrow;
    const mound = mesh(lumpy(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, 9).scale(1.15, 0.62, 1), own(new THREE.MeshStandardMaterial({ color: '#6d7c3c', roughness: 1 })), true);
    mound.position.copy(ground(x, y - 3.2, -0.03));
    const door = mesh(new THREE.BoxGeometry(0.16, 0.15, 0.1), own(new THREE.MeshStandardMaterial({ color: '#0c0a09', roughness: 1 })));
    door.position.copy(ground(x, y - 1.35, 0.06));
  }

  // ---------------------------------------------------------------- the beacon's fire
  const fire = new THREE.Group();
  {
    const m = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a30').multiplyScalar(2.2) }));
    const core = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe0a0').multiplyScalar(2) }));
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(own(new THREE.ConeGeometry(0.06 - i * 0.006, 0.3 + (i % 3) * 0.08, 6).translate(0, 0.13, 0)), i ? m : core);
      f.position.set(Math.cos(i * 1.3) * 0.055, 0, Math.sin(i * 1.3) * 0.055);
      fire.add(f);
    }
    const glow = new THREE.PointLight(0xff8a3a, 2.4, 3, 1.8);
    glow.position.y = 0.45;
    fire.add(glow);
    fire.position.copy(ground(PLACES.crown.x, PLACES.crown.y - 1.7, 0.46));
    fire.visible = false;
    scene.add(fire);
  }

  // ---------------------------------------------------------------- smoke, and cloud over the unknown
  const PUFFS = 5;
  const smoke = own(new THREE.InstancedMesh(own(new THREE.IcosahedronGeometry(0.05, 1)), own(new THREE.MeshStandardMaterial({ color: '#b8b2a8', transparent: true, opacity: 0.42, roughness: 1, depthWrite: false })), smokeAt.length * PUFFS));
  smoke.frustumCulled = false;
  scene.add(smoke);
  const drift = (time: number) => {
    smokeAt.forEach(({ p, when }, i) => {
      const there = stands(when) ? 1 : 0;
      for (let k = 0; k < PUFFS; k++) {
        const t = (time * 0.11 + k / PUFFS + i * 0.37) % 1;
        tmp.position.set(p.x + t * 0.22 + Math.sin(t * 7 + i) * 0.02, p.y + t * 0.55, p.z - t * 0.05);
        tmp.rotation.set(0, t * 3, 0);
        tmp.scale.setScalar(Math.sin(Math.min(1, t * 1.15) * Math.PI) * (0.5 + t * 1.2) * there);
        tmp.updateMatrix();
        smoke.setMatrixAt(i * PUFFS + k, tmp.matrix);
      }
    });
    smoke.instanceMatrix.needsUpdate = true;
  };

  interface Puff {
    at: THREE.Vector3;
    x: number;
    y: number;
    turn: number;
    size: number;
    now: number;
    want: number;
  }
  const puffs: Puff[] = [];
  {
    const r = rng(515);
    for (let y = 1; y < SHEET.h; y += 2.7)
      for (let x = 1 + (Math.round(y) % 2); x < SHEET.w; x += 2.9) {
        const [px, py] = [Math.min(SHEET.w - 1, x + r() * 1.6), Math.min(SHEET.h - 1, y + r() * 1.6)];
        // over the highest ground near it, so that no peak shows through
        const top = Math.max(...[-2, 0, 2].flatMap((dx) => [-2, 0, 2].map((dy) => land.height(px + dx, py + dy))));
        puffs.push({ at: ground(px, py).setY(top + 0.3 + r() * 0.22), x: px, y: py, turn: r() * 6, size: 0.44 + r() * 0.26, now: -1, want: 1 });
      }
  }
  const cloudMat = own(new THREE.MeshStandardMaterial({ color: '#cfd3da', emissive: '#8790a0', emissiveIntensity: 0.22, roughness: 1 }));
  const tuft = own(cottonBall(o.quality === 'high'));
  const clouds = columns(puffs).map((part) => {
    const it = own(new THREE.InstancedMesh(tuft, cloudMat, part.length));
    scene.add(it);
    return { it, part };
  });
  let clouding = true;
  const moveClouds = (dt: number) => {
    if (!clouding) return;
    clouding = false;
    for (const { it, part } of clouds) {
      let n = 0;
      for (const p of part) {
        if (p.now < 0 || reduced) p.now = p.want;
        const d = p.want - p.now;
        p.now = Math.abs(d) < 0.01 ? p.want : p.now + d * Math.min(1, dt * 2.2);
        if (p.now !== p.want) clouding = true;
        if (p.now < 0.02) continue;
        tmp.position.copy(p.at).setY(p.at.y + (1 - p.now) * 0.5);
        tmp.rotation.set(0, p.turn, 0);
        tmp.scale.setScalar(p.size * p.now);
        tmp.updateMatrix();
        it.setMatrixAt(n++, tmp.matrix);
      }
      it.count = n;
      it.visible = n > 0;
      it.instanceMatrix.needsUpdate = true;
      it.computeBoundingSphere();
    }
  };
  const lift = (seen: readonly PlaceId[]) => {
    const known: Pt[] = seen.map((p) => [PLACES[p].x, PLACES[p].y]);
    // from the quay the company sees across the flood
    if (seen.includes('sunken')) known.push([LAKE.x, LAKE.y]);
    for (const t of TRACKS) if (seen.includes(t.a) && seen.includes(t.b)) known.push(...roadLine(t.a, t.b).filter((_, i) => i % 6 === 0));
    for (const p of puffs) {
      const d = Math.min(...known.map(([x, y]) => Math.hypot(x - p.x, y - p.y)));
      const thick = smoothstep(SIGHT, SIGHT + 3, d + (vnoise(p.x * 0.3, p.y * 0.3, 2) - 0.5) * 4);
      p.want = thick < 0.45 ? 0 : thick;
    }
    clouding = true;
  };

  // ---------------------------------------------------------------- the way ahead, and the company
  const DOTS = 160;
  const dots = own(new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.5, 1)), own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc862').multiplyScalar(1.3) })), DOTS));
  dots.count = 0;
  dots.frustumCulled = false;
  const ring = new THREE.Mesh(own(new THREE.TorusGeometry(0.42, 0.022, 6, 40).rotateX(Math.PI / 2)), dots.material);
  ring.visible = false;
  scene.add(dots, ring);
  const markWay = (from: PlaceId, way: readonly PlaceId[]) => {
    let n = 0;
    way.forEach((p, i) => {
      for (const [k, [x, y]] of roadLine(i ? way[i - 1] : from, p).entries()) {
        if (k % 4 || n >= DOTS) continue;
        tmp.position.copy(ground(x, y, 0.05));
        tmp.rotation.set(0, 0, 0);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        dots.setMatrixAt(n++, tmp.matrix);
      }
    });
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    ring.visible = way.length > 0;
    if (way.length) ring.position.copy(ground(PLACES[way[way.length - 1]].x, PLACES[way[way.length - 1]].y, 0.05));
  };

  const pieces: Array<{ rig: Rig; dx: number; dy: number }> = [];
  const company = new THREE.Group();
  scene.add(company);
  const SPOTS: Pt[] = [[0, 0.75], [-0.95, -0.1], [0.95, -0.1], [0, -0.95]];
  let spot: Pt = [PLACES.alderwick.x, PLACES.alderwick.y];
  let heading = 0;
  const place = () => {
    for (const { rig, dx, dy } of pieces) {
      const [x, y] = [spot[0] + dx, spot[1] + dy];
      rig.root.position.copy(ground(x, y));
      rig.root.rotation.y = heading;
    }
  };
  let live = true;
  void loadFigures(HERO_ORDER)
    .then(() => {
      if (!live) return;
      HERO_ORDER.forEach((cls: HeroClass, i) => {
        const rig = createHeroRig(cls, { seed: i + 1, quality: o.quality, reducedMotion: reduced });
        rig.root.scale.setScalar(PIECE);
        company.add(rig.root);
        pieces.push({ rig, dx: SPOTS[i][0], dy: SPOTS[i][1] });
      });
      place();
    })
    // the map can do without its figures: the names over it still say where the company is
    .catch((e: unknown) => console.warn('vale map: no figures', e));

  // ---------------------------------------------------------------- light
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  const sky = new THREE.HemisphereLight(0xffffff, 0x554433, 1);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.setScalar(o.quality === 'high' ? 2048 : 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target, sky);
  scene.background = new THREE.Color();
  /** Where the sun or the moon stands at each watch. */
  const SUN = [[-7, 5.2, 4], [-3, 9, 5], [8, 4, 3.5], [4, 8, -4]] as const;
  let watch = 1;
  let shade = -1;
  const from = new THREE.Vector3(...SUN[1]);
  const light = (k: number) => {
    const h = atHour(BIOME_DEFS.village, watch);
    const c = new THREE.Color();
    sun.color.lerp(c.set(h.key), k);
    sun.intensity += (h.keyIntensity * 1.15 - sun.intensity) * k;
    sky.color.lerp(c.set(h.sky), k);
    sky.groundColor.lerp(c.set(h.ground), k);
    sky.intensity += (h.hemi * 1.1 - sky.intensity) * k;
    (scene.background as THREE.Color).lerp(c.set(h.background).multiplyScalar(0.12), k);
    from.lerp(new THREE.Vector3(...SUN[watch]), k);
    const win = mats.get('window')!;
    win.emissiveIntensity += ((h.glow > 0.5 ? 2.4 : 0.25) - win.emissiveIntensity) * k;
    shade = k === 1 ? 0 : Math.max(0, shade - 0.02);
  };

  // ---------------------------------------------------------------- the view
  const eye = { x: 0, z: 0, d: DIST.start };
  const goal = { x: 0, z: 0, d: DIST.start };
  let [vw, vh] = [1, 1];
  let [padR, padB] = [0, 0];
  let moved = true;
  let started = false;
  const clampGoal = () => {
    goal.d = Math.min(DIST.max, Math.max(DIST.min, goal.d));
    goal.x = Math.min(W / 2 - 0.5, Math.max(-W / 2 + 0.5, goal.x));
    goal.z = Math.min(H / 2 + 0.4, Math.max(-H / 2 + 0.6, goal.z));
  };
  const setCamera = () => {
    const y = 0.4;
    cam.position.set(eye.x, y + Math.sin(PITCH) * eye.d, eye.z + Math.cos(PITCH) * eye.d);
    cam.lookAt(eye.x, y, eye.z);
    // the sun's shadows cover what is in view
    const half = Math.min(11, eye.d * 0.72 * Math.max(1, cam.aspect * 0.62));
    const s = sun.shadow.camera;
    [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-half, half, half, -half, 0.5, 40];
    s.updateProjectionMatrix();
    sun.target.position.set(eye.x, 0, eye.z - eye.d * 0.08);
    sun.position.copy(from).multiplyScalar(1.7).add(sun.target.position);
  };
  const v = new THREE.Vector3();
  const spots = Object.fromEntries(PLACE_IDS.map((p) => [p, ground(PLACES[p].x, PLACES[p].y, 0)])) as Record<PlaceId, THREE.Vector3>;
  const onScreen = (p: PlaceId): Pt => {
    v.copy(spots[p]).project(cam);
    return [((v.x + 1) / 2) * vw, ((1 - v.y) / 2) * vh];
  };
  let seen: readonly PlaceId[] = [];
  const label = () => seen.forEach((p) => o.onLabel(p, ...onScreen(p)));
  const resize = () => {
    vw = Math.max(1, canvas.clientWidth);
    vh = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(o.quality === 'high' ? 2 : o.quality === 'medium' ? 1.5 : 1, window.devicePixelRatio || 1));
    renderer.setSize(vw, vh, false);
    cam.aspect = vw / vh;
    // the middle of the view is the middle of what the panels leave free
    cam.setViewOffset(vw, vh, padR / 2, padB / 2, vw, vh);
    cam.updateProjectionMatrix();
    moved = true;
  };

  const touches = new Map<number, Pt>();
  let travelled = 0;
  let spread = 0;
  const scale = () => (2 * Math.tan((cam.fov * Math.PI) / 360) * eye.d) / vh;
  const local = (e: PointerEvent | WheelEvent): Pt => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, local(e));
    if (touches.size === 1) travelled = 0;
    spread = 0;
  };
  const move = (e: PointerEvent) => {
    const was = touches.get(e.pointerId);
    if (!was) return;
    const now = local(e);
    touches.set(e.pointerId, now);
    const share = touches.size;
    const [dx, dy] = [(now[0] - was[0]) / share, (now[1] - was[1]) / share];
    travelled += Math.hypot(dx, dy);
    goal.x -= dx * scale();
    goal.z -= (dy * scale()) / Math.sin(PITCH);
    if (share === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (spread) goal.d *= spread / d;
      spread = d;
      travelled = 99;
    }
    clampGoal();
  };
  const up = (e: PointerEvent) => {
    if (!touches.delete(e.pointerId) || e.type === 'pointercancel' || touches.size || travelled > 8) return;
    const [x, y] = local(e);
    const near = seen.map((p) => ({ p, d: Math.hypot(onScreen(p)[0] - x, onScreen(p)[1] - y) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 56) o.onPick(near.p);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    goal.d *= Math.exp(e.deltaY * 0.0012);
    clampGoal();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });

  // ---------------------------------------------------------------- walking, and the frame loop
  let step: { line: Pt[]; t: number; end: number; done(): void } | null = null;
  const stride = (dt: number) => {
    if (!step) return;
    const n = step.line.length - 1;
    step.t = Math.min(step.end, step.t + (dt * PACE * 3) / n);
    const f = step.t * n;
    const i = Math.min(n - 1, Math.floor(f));
    const [a, b] = [step.line[i], step.line[i + 1]];
    spot = [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)];
    const turn = Math.atan2(b[0] - a[0], b[1] - a[1]);
    heading += Math.atan2(Math.sin(turn - heading), Math.cos(turn - heading)) * Math.min(1, dt * 9);
    place();
    [goal.x, goal.z] = toWorld(...spot);
    clampGoal();
    if (step.t < step.end) return;
    pieces.forEach((p) => p.rig.setMoving(false));
    const { done } = step;
    step = null;
    done();
  };
  let last = 0;
  let shown = 0;
  let frame = 0;
  const loop = (now: number) => {
    if (!live) return;
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    stride(dt);
    const k = reduced && !step ? 1 : 1 - Math.exp(-dt * 7);
    for (const a of ['x', 'z', 'd'] as const) {
      const d = goal[a] - eye[a];
      if (Math.abs(d) < 0.0005) continue;
      eye[a] += d * k;
      moved = true;
    }
    if (shade !== 0) light(reduced || shade < 0 ? 1 : 1 - Math.exp(-dt * 3));
    if (moved || shade !== 0) setCamera();
    if (moved || shade !== 0 || step || pieces.length !== shown) renderer.shadowMap.needsUpdate = true;
    shown = pieces.length;
    moveClouds(dt);
    if (!reduced || last < 100) drift(now / 1000);
    if (fire.visible && !reduced) fire.children.forEach((f, i) => i < 5 && f.scale.set(1, 0.85 + Math.sin(now / 90 + i * 2) * 0.2, 1));
    if (ring.visible) ring.scale.setScalar(reduced ? 1 : 1 + smooth01(0.5 + Math.sin(now / 420) / 2) * 0.12);
    for (const p of pieces) p.rig.update(dt, now / 1000);
    renderer.render(scene, cam);
    if (moved) label();
    moved = false;
  };
  for (const x of phased) x.it.visible = stands(x.when);
  drift(0);
  resize();
  frame = requestAnimationFrame(loop);

  const focus = (p: PlaceId) => {
    [goal.x, goal.z] = toWorld(PLACES[p].x, PLACES[p].y);
    clampGoal();
  };

  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__valeGl = renderer;

  return {
    show(s) {
      if (s.seen !== seen) {
        seen = s.seen;
        lift(seen);
        moved = true;
      }
      if (s.watch !== watch || shade < 0) {
        watch = s.watch;
        shade = started ? 1 : -1;
      }
      fire.visible = s.beacon;
      if (s.won.join() !== chapters.join()) {
        chapters = s.won;
        for (const x of phased) x.it.visible = stands(x.when);
        drift(last / 1000);
        moved = true;
      }
      markWay(s.at, s.way);
      if (!step) {
        const road = s.barred && roadLine(s.at, s.barred);
        spot = road ? road[Math.floor(road.length / 2)] : [PLACES[s.at].x, PLACES[s.at].y];
        place();
      }
      if (!started) {
        started = true;
        [goal.x, goal.z] = toWorld(...spot);
        clampGoal();
        // a tall, narrow view stands further back
        goal.d = vw < vh ? 11 : DIST.start;
        Object.assign(eye, goal);
        moved = true;
      }
    },
    walk(a, b, half) {
      return new Promise((done) => {
        pieces.forEach((p) => p.rig.setMoving(true));
        step = { line: roadLine(a, b), t: 0, end: half ? 0.5 : 1, done };
      });
    },
    focus,
    inset(right, bottom) {
      if (right === padR && bottom === padB) return;
      [padR, padB] = [right, bottom];
      resize();
    },
    resize,
    setReducedMotion(r) {
      reduced = r;
      pieces.forEach((p) => p.rig.setReducedMotion(r));
    },
    dispose() {
      live = false;
      cancelAnimationFrame(frame);
      step?.done();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      pieces.forEach((p) => p.rig.dispose());
      owned.forEach((x) => x.dispose());
      releaseFigures();
      disposeMaterials();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
