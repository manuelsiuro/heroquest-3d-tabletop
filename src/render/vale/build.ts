// Raises all that stands on the vale's map: woods, rocks and reeds (plants.ts, woods.ts; those under
// cloud are left out), houses, ruins and bridges (merged by material), their smoke, fires and lights.

import * as THREE from 'three';
import { PLACES } from '../../content/world/places';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergePlain, plain } from '../geometry';
import { asOneStone, building, BUILDING_MATS, type BuildingMat } from '../models/buildings';
import { lumpy, paintedMaterial } from '../models/nature';
import { ruin, RUIN_KINDS, type RuinKind } from '../models/ruins';
import type { Quality } from '../types';
import { createSmoke, type Clouds, type Plume } from './clouds';
import { createFires, type Fire, type Halo } from './fires';
import type { Skylight } from './hours';
import { CLEFT, toWorld, type Land } from './land';
import { isLandmark, landmark, LANDMARK_HUE } from './landmarks';
import { growPlants, SMALL } from './plants';
import { type AddMesh, meshAdder, onGround, type Own } from './stage';
import { cityThings, placeThings, type Glow, type Light, type Phase, type Put } from './things';
import { createWoods } from './woods';

/** Where the city's houses begin, in the world's own units. */
const CITY_EDGE = toWorld(92, 0)[0];
const isRuin = (kind: string): kind is RuinKind => (RUIN_KINDS as readonly string[]).includes(kind);

export interface Stage {
  scene: THREE.Scene;
  land: Land;
  quality: Quality;
  light: Skylight;
  wool: THREE.Texture;
  clouds: Clouds;
  own: Own;
}
export interface Built {
  /** What the company has done: what stands and what burns follows. */
  stage(facts: readonly string[]): void;
  /** Leaves out what stands under thick cloud. */
  cull(): void;
  /** Fits the woods to a new view. */
  look(view: THREE.Camera, sun: THREE.Camera): void;
  windows: THREE.MeshStandardMaterial;
}

function raiseBridges(land: Land, tmp: THREE.Object3D, add: (m: BuildingMat, g: THREE.BufferGeometry) => void) {
  // plank bridges where roads cross the river
  for (const br of land.bridges) {
    tmp.position.copy(onGround(land, ...br.at)).setY(br.y + 0.075);
    tmp.rotation.set(0, br.turn, 0);
    tmp.scale.setScalar(1);
    tmp.updateMatrix();
    const deck = [new THREE.BoxGeometry(0.72, 0.03, 0.2), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.72, 0.05, 0.02).translate(0, 0.045, s * 0.1))];
    for (const g of deck) add('plank', plain(g, tmp.matrix));
  }
  // rope bridges over the miners' cleft
  for (const n of [10, 21, 32]) {
    const [x, y] = CLEFT[n];
    const side = (dy: number) => onGround(land, x, y + dy, 0.03);
    const [a, b] = [side(-1.35), side(1.35)];
    tmp.position.copy(a).lerp(b, 0.5);
    tmp.scale.setScalar(1);
    tmp.lookAt(b);
    tmp.updateMatrix();
    const len = a.distanceTo(b);
    const deck = [new THREE.BoxGeometry(0.09, 0.015, len), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.012, 0.012, len).translate(s * 0.05, 0.07, 0)), ...[-1, 1].flatMap((s) => [-1, 1].map((e) => new THREE.BoxGeometry(0.02, 0.14, 0.02).translate(s * 0.05, 0.03, (e * len) / 2)))];
    for (const g of deck) add('timber', plain(g, tmp.matrix));
  }
}

/** The thane's mound, green, with a dark door. */
function raiseMound(land: Land, mesh: AddMesh, own: Own) {
  const { x, y } = PLACES.barrow;
  const mound = mesh(lumpy(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, 9).scale(1.15, 0.62, 1), own(new THREE.MeshStandardMaterial({ color: '#6d7c3c', roughness: 1 })), true);
  mound.position.copy(onGround(land, x, y - 3.2, -0.03));
  const door = mesh(new THREE.BoxGeometry(0.16, 0.15, 0.1), own(new THREE.MeshStandardMaterial({ color: '#0c0a09', roughness: 1 })));
  door.position.copy(onGround(land, x, y - 1.35, 0.06));
}

export function buildAll({ scene, land, quality, light: u, wool, clouds, own }: Stage): Built {
  const tmp = new THREE.Object3D();
  const ground = (x: number, y: number, lift = 0) => onGround(land, x, y, lift);
  const mesh = meshAdder(scene, own);

  // ---------------------------------------------------------------- what was built
  const mats = new Map<BuildingMat, THREE.MeshStandardMaterial>();
  /** One mesh a material, made again when the company changes something: what stands is as many draws at any time. */
  // (and one for the dead city, which is seldom in view together with the vale)
  const stone = new Map<string, { it: THREE.Mesh; parts: Array<{ g: THREE.BufferGeometry; when: Phase }> }>();
  const plumes: Array<Plume & { when: Phase }> = [];
  const fires: Array<Fire & { when: Phase }> = [];
  const halos: Array<Halo & { when: Phase }> = [];
  const stages = new Map<Phase, Map<string, THREE.BufferGeometry[]>>([['', new Map()]]);
  const add = (m: BuildingMat, g: THREE.BufferGeometry, when: Phase = '', hue?: string) => {
    m = asOneStone(m, g, hue);
    if (!stages.has(when)) stages.set(when, new Map());
    const parts = stages.get(when)!;
    g.computeBoundingBox();
    const key = `${m}|${g.boundingBox!.min.x > CITY_EDGE ? 'east' : 'west'}`;
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key)!.push(g);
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
  raiseBridges(land, tmp, add);
  for (const [when, parts] of stages)
    for (const [key, list] of parts) {
      const m = key.split('|')[0] as BuildingMat;
      if (!mats.has(m)) mats.set(m, own(BUILDING_MATS[m]().clone()));
      mats.get(m)!.vertexColors = m === 'stone';
      if (!stone.has(key)) stone.set(key, { it: mesh(new THREE.BufferGeometry(), mats.get(m)!, m !== 'window' && m !== 'fire'), parts: [] });
      stone.get(key)!.parts.push({ g: own(mergePlain(list)), when });
    }
  raiseMound(land, mesh, own);
  const smoke = createSmoke(scene, plumes, wool, u, own);
  const burn = createFires(scene, fires, halos, u, own);

  // ---------------------------------------------------------------- what grows
  const plants = growPlants(land, quality, builtUp);
  const woods = createWoods(scene, own(paintedMaterial()), plants, quality, quality !== 'low', (p) => ground(p.x, p.y, -0.01), own);

  return {
    windows: mats.get('window')!,
    cull: () => woods.cull((x, y) => clouds.over(x, y) > 0.93),
    look: woods.look,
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
