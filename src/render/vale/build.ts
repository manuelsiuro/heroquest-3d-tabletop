// Raises all that stands on the vale's map: woods, rocks and reeds (instanced, in strips, those under
// cloud left out), houses, ruins and bridges (merged by material), their smoke, fires and lights.

import * as THREE from 'three';
import { PLACES } from '../../content/world/places';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, smoothstep, vnoise } from '../../lib/math';
import { mergePlain, plain } from '../geometry';
import { asOneStone, building, BUILDING_MATS, type BuildingMat } from '../models/buildings';
import { boulder, lumpy, paintedMaterial, TREES, tuft, type TreeKind } from '../models/nature';
import { ruin, RUIN_KINDS, type RuinKind } from '../models/ruins';
import type { Quality } from '../types';
import { createSmoke, type Clouds, type Plume } from './clouds';
import { createFires, type Fire, type Halo } from './fires';
import type { Skylight } from './hours';
import { cityAt, CLEFT, inField, SHEET, toWorld, type Land, woodAt } from './land';
import { isLandmark, landmark, LANDMARK_HUE } from './landmarks';
import { cityThings, placeThings, wildYard, type Glow, type Light, type Phase, type Put } from './things';

/** Trees, houses and stones share one scale; the company are large pieces on a small world. */
const SMALL = 0.17;
const TREE_STEP: Record<Quality, number> = { high: 1, medium: 1.3, low: 1.75 };
const isRuin = (kind: string): kind is RuinKind => (RUIN_KINDS as readonly string[]).includes(kind);

export interface Stage {
  scene: THREE.Scene;
  land: Land;
  quality: Quality;
  light: Skylight;
  wool: THREE.Texture;
  clouds: Clouds;
  own: <T extends { dispose(): void }>(x: T) => T;
}
export interface Built {
  /** What the company has done: what stands and what burns follows. */
  stage(facts: readonly string[]): void;
  /** Leaves out what stands under thick cloud. */
  cull(): void;
  windows: THREE.MeshStandardMaterial;
}
/** A point of the sheet on the ground. */
export const onGround = (land: Land, x: number, y: number, lift = 0) => {
  const [wx, wz] = toWorld(x, y);
  return new THREE.Vector3(wx, land.height(x, y) + lift, wz);
};

interface Spot {
  x: number;
  y: number;
  s: number;
  turn: number;
  tone: number;
}

export function buildAll({ scene, land, quality, light: u, wool, clouds, own }: Stage): Built {
  const tmp = new THREE.Object3D();
  const ground = (x: number, y: number, lift = 0) => onGround(land, x, y, lift);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const it = new THREE.Mesh(own(g), m);
    it.castShadow = cast;
    it.receiveShadow = true;
    scene.add(it);
    return it;
  };

  // ---------------------------------------------------------------- what was built
  const mats = new Map<BuildingMat, THREE.MeshStandardMaterial>();
  /** One mesh a material, made again when the company changes something: what stands is as many draws at any time. */
  const stone = new Map<BuildingMat, { it: THREE.Mesh; parts: Array<{ g: THREE.BufferGeometry; when: Phase }> }>();
  const plumes: Array<Plume & { when: Phase }> = [];
  const fires: Array<Fire & { when: Phase }> = [];
  const halos: Array<Halo & { when: Phase }> = [];
  const stages = new Map<Phase, Map<BuildingMat, THREE.BufferGeometry[]>>([['', new Map()]]);
  const add = (m: BuildingMat, g: THREE.BufferGeometry, when: Phase = '', hue?: string) => {
    m = asOneStone(m, g, hue);
    if (!stages.has(when)) stages.set(when, new Map());
    const parts = stages.get(when)!;
    if (!parts.has(m)) parts.set(m, []);
    parts.get(m)!.push(g);
  };
  let seed = 3;
  const put: Put = (kind, x, y, { w = 1, h = 1, turn = 0, scale = 1, when = '' } = {}) => {
    const b = isLandmark(kind) ? landmark(kind, 7) : isRuin(kind) ? ruin(kind, w, h, seed++) : building({ kind, w, h }, seed++);
    const hues = isLandmark(kind) ? LANDMARK_HUE[kind] : undefined;
    tmp.position.copy(ground(x, y, -0.012));
    tmp.rotation.set(0, turn, 0);
    tmp.scale.setScalar(SMALL * scale);
    tmp.updateMatrix();
    for (const [m, g] of b.parts) add(m, g.applyMatrix4(tmp.matrix), when, hues?.[m]);
    for (const p of b.smoke) plumes.push({ p: new THREE.Vector3(...p).applyMatrix4(tmp.matrix), size: kind === 'pyre' ? 2.4 : kind === 'forgeFire' ? 1.7 : kind === 'campfire' ? 0.6 : 1, when });
    for (const l of b.lights) halos.push({ at: new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(tmp.matrix), size: 0.17 + l.intensity * 0.05, color: l.fire ? '#ff7a30' : '#ffab55', day: l.fire ? 0.25 : 0, flicker: l.fire ? 1 : 0, when });
    if (kind === 'lampFire' || kind === 'forgeFire' || kind === 'citadelFire') halos.push({ at: ground(x, y, kind === 'citadelFire' ? 1 : 0.18).add(new THREE.Vector3(0, 0, 0.12)), size: kind === 'lampFire' ? 0.3 : 0.55, color: '#ff8038', day: 0.2, flicker: 1, when });
  };
  const fire: Light = (x, y, { size, up, when = '' }) => {
    fires.push({ at: ground(x, y, up), size, when });
    halos.push({ at: ground(x, y, up + 0.06), size: 0.22 + size, color: '#e86a28', day: 0.08, flicker: 1, when });
  };
  const glow: Glow = (x, y, { color, size, up, day = 0, when = '' }) => halos.push({ at: ground(x, y, up), size, color, day, flicker: 0, when });
  placeThings(put, fire, glow);
  const builtUp = cityThings(put, fire, land);
  // plank bridges where roads cross the river
  for (const br of land.bridges) {
    tmp.position.copy(ground(...br.at)).setY(br.y + 0.075);
    tmp.rotation.set(0, br.turn, 0);
    tmp.scale.setScalar(1);
    tmp.updateMatrix();
    const deck = [new THREE.BoxGeometry(0.72, 0.03, 0.2), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.72, 0.05, 0.02).translate(0, 0.045, s * 0.1))];
    for (const g of deck) add('plank', plain(g, tmp.matrix));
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
    for (const g of deck) add('timber', plain(g, tmp.matrix));
  }
  for (const [when, parts] of stages)
    for (const [m, list] of parts) {
      if (!mats.has(m)) mats.set(m, own(BUILDING_MATS[m]().clone()));
      mats.get(m)!.vertexColors = m === 'stone';
      if (!stone.has(m)) stone.set(m, { it: mesh(new THREE.BufferGeometry(), mats.get(m)!, m !== 'window' && m !== 'fire'), parts: [] });
      stone.get(m)!.parts.push({ g: own(mergePlain(list)), when });
    }
  {
    // the thane's mound, green, with a dark door
    const { x, y } = PLACES.barrow;
    const mound = mesh(lumpy(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, 9).scale(1.15, 0.62, 1), own(new THREE.MeshStandardMaterial({ color: '#6d7c3c', roughness: 1 })), true);
    mound.position.copy(ground(x, y - 3.2, -0.03));
    const door = mesh(new THREE.BoxGeometry(0.16, 0.15, 0.1), own(new THREE.MeshStandardMaterial({ color: '#0c0a09', roughness: 1 })));
    door.position.copy(ground(x, y - 1.35, 0.06));
  }
  const smoke = createSmoke(scene, plumes, wool, u, own);
  const burn = createFires(scene, fires, halos, u, own);

  // ---------------------------------------------------------------- what grows
  const painted = own(paintedMaterial());
  /** Strips of the sheet, each a mesh of its own, so that those out of view are not drawn. */
  const strips: Array<{ it: THREE.InstancedMesh; part: Spot[]; hid: boolean[] }> = [];
  const c = new THREE.Color();
  const fill = (s: (typeof strips)[number]) => {
    let n = 0;
    s.part.forEach((p, i) => {
      if (s.hid[i]) return;
      tmp.position.copy(ground(p.x, p.y, -0.01));
      tmp.rotation.set(0, p.turn, 0);
      tmp.scale.setScalar(p.s);
      tmp.updateMatrix();
      s.it.setMatrixAt(n, tmp.matrix);
      s.it.setColorAt(n++, c.setScalar(p.tone));
    });
    s.it.count = n;
    s.it.visible = n > 0;
    s.it.instanceMatrix.needsUpdate = true;
    if (s.it.instanceColor) s.it.instanceColor.needsUpdate = true;
    if (n) s.it.computeBoundingSphere();
  };
  const plant = (g: THREE.BufferGeometry, spots: readonly Spot[], cast = true) => {
    own(g);
    const parts: Spot[][] = Array.from({ length: 6 }, () => []);
    for (const p of spots) parts[Math.min(5, Math.floor((p.x / SHEET.w) * 6))].push(p);
    for (const part of parts) {
      if (!part.length) continue;
      const it = own(new THREE.InstancedMesh(g, painted, part.length));
      it.castShadow = cast;
      it.receiveShadow = true;
      scene.add(it);
      strips.push({ it, part, hid: part.map(() => false) });
    }
  };
  {
    const r = rng(1207);
    const step = TREE_STEP[quality];
    const spots: Record<TreeKind, Spot[]> = { spruce: [], oak: [], birch: [], bare: [] };
    const bushes: Spot[] = [];
    for (let y = 0.6; y < SHEET.h - 0.4; y += step)
      for (let x = 0.6; x < SHEET.w - 0.4; x += step) {
        const [px, py] = [Math.min(SHEET.w - 0.5, x + r() * step * 0.9), Math.min(SHEET.h - 0.5, y + r() * step * 0.9)];
        const pick = r();
        const [size, turn, tone] = [0.8 + r() * 0.5, r() * 6.3, 0.85 + r() * 0.3];
        const chance = r();
        if (cityAt(px, py) > 0.45) {
          // green comes back to the city's yards, and its burnt trees still stand
          const wild = wildYard(land, px, py);
          if (builtUp(px, py)) continue;
          if (chance < wild * 0.5) spots[pick < 0.6 ? 'oak' : 'birch'].push({ x: px, y: py, s: SMALL * size * 0.72, turn, tone: tone * 0.85 });
          else if (chance < wild * 0.95) bushes.push({ x: px, y: py, s: 0.35 + size * 0.35, turn, tone });
          else if (chance > 0.965 && land.road(px, py) > 1 && land.place(px, py) > 3) spots.bare.push({ x: px, y: py, s: SMALL * size * 0.95, turn, tone: tone * 0.7 });
          continue;
        }
        // a lone tree stands in the meadows here and there
        const lone = pick < 0.012 && land.road(px, py) > 1 && land.place(px, py) > 3.5 && land.river(px, py) > 1 && land.mountain(px, py) < 0.4 && !inField(px, py);
        if (!lone && chance > woodAt(land, px, py) * 0.85) continue;
        const cold = smoothstep(0.02, 0.2, land.mountain(px, py)) + smoothstep(30, 12, py) * smoothstep(48, 30, px) * 0.9;
        const kind: TreeKind = pick * 50 % 1 < cold ? 'spruce' : pick * 90 % 1 < 0.05 ? 'bare' : pick * 70 % 1 < 0.22 ? 'birch' : 'oak';
        spots[kind].push({ x: px, y: py, s: SMALL * size * (step > 1 ? 1.12 : 1), turn, tone });
      }
    // the gallows oak, older and wider than any
    const { x, y } = PLACES.oak;
    spots.oak.push({ x: x - 0.4, y: y - 1.5, s: SMALL * 3.2, turn: 1, tone: 0.92 });
    for (const kind of Object.keys(spots) as TreeKind[]) plant(TREES[kind](7), spots[kind]);
    const rocks: Spot[] = [];
    for (let n = 0; n < 620; n++) {
      const [px, py] = [r() * SHEET.w, r() * SHEET.h];
      if (r() > smoothstep(0.12, 0.5, land.mountain(px, py)) + 0.04 || land.road(px, py) < 0.8 || land.place(px, py) < 2 || cityAt(px, py) > 0.5 || land.cleft(px, py) < 1.2) continue;
      rocks.push({ x: px, y: py, s: 0.12 + r() ** 2 * 0.36, turn: r() * 6, tone: 0.75 + r() * 0.35 });
    }
    plant(boulder(5, '#85827c', '#55524d'), rocks);
    // reeds and rough grass: along the water, in the weeds
    if (quality !== 'low') {
      for (let n = 0; n < 9000; n++) {
        const [px, py] = [r() * SHEET.w, r() * SHEET.h];
        const d = land.river(px, py);
        if (d < 0.35 || d > 1.05 || land.mountain(px, py) > 0.25 || land.road(px, py) < 0.7 || vnoise(px * 0.5, py * 0.5, 71) < 0.45) continue;
        bushes.push({ x: px, y: py, s: 0.4 + r() * 0.45, turn: r() * 6, tone: 0.9 + r() * 0.3 });
      }
      plant(tuft(4, '#a9a55a', '#4f5f30').scale(0.62, 0.8, 0.62), bushes, false);
    }
  }
  strips.forEach(fill);

  return {
    windows: mats.get('window')!,
    cull() {
      for (const s of strips) {
        let changed = false;
        s.part.forEach((p, i) => {
          const hid = clouds.over(p.x, p.y) > 0.93;
          if (hid !== s.hid[i]) changed = true;
          s.hid[i] = hid;
        });
        if (changed) fill(s);
      }
    },
    stage(facts) {
      const stands = (when: Phase) => !when || when.split(' ').every((x) => facts.includes(x.slice(1)) === (x[0] === '+'));
      for (const s of stone.values()) {
        const up = s.parts.map(({ when }) => stands(when));
        const key = up.join();
        if (s.it.userData.up === key) continue;
        s.it.userData.up = key;
        const standing = s.parts.filter((_, i) => up[i]).map((x) => x.g);
        const g = standing.length ? mergeGeometries(standing) : null;
        s.it.geometry.dispose();
        s.it.visible = Boolean(g);
        if (g) s.it.geometry = own(g);
      }
      smoke((i) => stands(plumes[i].when));
      burn((i) => stands(fires[i].when), (i) => stands(halos[i].when));
    },
  };
}
