// The modelled scenery (public/scenery, made by blender/scenery): a piece standing on the board, with what
// moves on it, its flames and its light. The models are loaded once each and copied.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { catalogueUrl } from '../../lib/catalogueUrl';
import { smooth01 } from '../../lib/math';
import type { DoorProp, LightAnchor, Prop, Quality } from '../types';
import { flameFlicker } from './flame';
import { freeModel } from './figureAssets';
import { modelsReducedMotion, towards } from './motion';
import { INTERIOR_ORDER, PUNCH_ORDER } from './kit';
import { cachedGeo } from './kitCache';
import { mat } from './kitMaterials';
import { addFlames, finish, shell } from './propShell';
import { LIVELY } from './sceneryLife';
import type { Motion } from './sceneryLife/kinds';

let loader: GLTFLoader | null = null;
const models = new Map<string, THREE.Object3D>();
const pending = new Map<string, Promise<void>>();

/** Loads these pieces' models. One that does not come is left out: what it stands for keeps its plain look. */
export function loadScenery(ids: readonly string[]): Promise<void> {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const from = loader;
  return Promise.all(
    ids.map((id) => {
      if (models.has(id)) return undefined;
      let p = pending.get(id);
      if (!p) {
        p = from.loadAsync(catalogueUrl(`scenery/${id}.glb`)).then(
          ({ scene }) => void models.set(id, scene),
          (e) => console.warn(`scenery ${id}:`, e)
        );
        pending.set(id, p);
        void p.then(() => pending.delete(id));
      }
      return p;
    })
  ).then(() => undefined);
}

/** Forgets the models the next map does not use (never while a world stands). */
export function forgetScenery(keep: readonly string[]) {
  for (const [id, m] of models) {
    if (keep.includes(id)) continue;
    freeModel(m);
    models.delete(id);
  }
}

/** Frees what the models hold on the graphics card (renderer teardown); they stay in memory. */
export function freeScenery() {
  for (const m of models.values()) freeModel(m);
}

const TAU = Math.PI * 2;
const shift = new THREE.Vector3();

/** Moves `part`, which rests at `rest`, as `m` says at time `t`. */
function pose(part: THREE.Object3D, rest: THREE.Vector3, m: Motion, t: number, open: number) {
  if ('turn' in m) part.rotation[m.turn] = t * m.speed;
  else if ('swing' in m) part.rotation[m.swing] = Math.sin((t / m.period) * TAU) * m.reach;
  else if ('slide' in m) {
    part.position.x = rest.x + Math.sin((t / m.period) * TAU) * m.slide;
    part.rotation.z = -t * m.spin;
  } else if ('bob' in m) part.position.y = rest.y + Math.sin((t / m.period) * TAU) * m.bob;
  else if ('opens' in m) part.rotation[m.axis ?? 'y'] = smooth01(open) * m.opens;
  else part.position.copy(rest).addScaledVector(shift.set(...m.shifts), smooth01(open));
}

export interface SceneryProp extends Prop, DoorProp {
  /** A moving part by name (blender/lib/piece.py). */
  part(name: string): THREE.Object3D | undefined;
  /** Stops its moving parts where they are (someone else moves them), or lets them go on. */
  hold(still: boolean): void;
}

/** A piece of scenery standing at the origin, its back to the wall at -z, or null if its model is not loaded. A door's opens; the others ignore setOpen. */
export function createScenery(id: string | undefined, quality: Quality): SceneryProp | null {
  const loaded = id === undefined ? undefined : models.get(id);
  if (id === undefined || !loaded) return null;
  const model = loaded.clone();
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const see = (mesh.material as THREE.Material).transparent;
    mesh.castShadow = quality !== 'low' && !see;
    mesh.receiveShadow = !see;
    // (a still part never moves again, so the batcher may draw it with its copies)
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
  });
  const { moves = {}, flames = [], flameStyle, hole, light: lamp } = LIVELY[id] ?? {};
  const built = shell([], id);
  built.inner.add(model);
  if (hole) {
    // cut out of the floor drawn before it, then the pit's inside drawn there (see kit.ts, PUNCH_ORDER)
    const punch = new THREE.Mesh(cachedGeo(`hole:${hole}`, () => new THREE.PlaneGeometry(...hole).rotateX(-Math.PI / 2).translate(0, 0.002, 0)), mat('punch'));
    punch.renderOrder = PUNCH_ORDER;
    // dark earth behind its stones, for what shows between them (a box seen from inside)
    const [w, d] = hole;
    const earth = new THREE.Mesh(cachedGeo(`earth:${hole}`, () => new THREE.BoxGeometry(w + 0.16, 0.7, d + 0.16).scale(-1, 1, 1).translate(0, -0.36, 0)), mat('earth'));
    earth.renderOrder = INTERIOR_ORDER;
    built.inner.add(punch, earth);
    // (its meshes only: the order of a group goes before everything else's)
    model.traverse((o) => o instanceof THREE.Mesh && (o.renderOrder = INTERIOR_ORDER));
  }
  addFlames(built, flames, flameStyle);
  const parts = Object.entries(moves).map(([name, m]) => {
    const part = model.getObjectByName(`move_${name}`)!;
    return { m, part, rest: part.position.clone() };
  });
  const light: LightAnchor | undefined = lamp && { position: new THREE.Vector3(...lamp.at), color: lamp.color, intensity: lamp.intensity, flicker: lamp.flicker };
  let open = 0;
  let wanted = 0;
  let held = false;
  const prop = finish(built, (dt, t) => {
    open = towards(open, wanted, dt / 0.8);
    const still = modelsReducedMotion();
    if (!held) for (const { m, part, rest } of parts) pose(part, rest, m, still ? 0 : t, open);
    if (light && lamp) light.intensity = lamp.intensity * (1 + (flameFlicker(t) - 1) * lamp.flicker * 2);
  });
  return Object.assign(prop, { light, setOpen: (o: boolean) => void (wanted = o ? 1 : 0), part: (name: string) => model.getObjectByName(`move_${name}`), hold: (still: boolean) => void (held = still) });
}
