// The modelled scenery (public/scenery, made by blender/scenery): a piece standing on the board, with what
// moves on it, its flames and its light. The models are loaded once each and copied.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { catalogueUrl } from '../../lib/catalogueUrl';
import { smooth01 } from '../../lib/math';
import type { DoorProp, LightAnchor, Prop, Quality } from '../types';
import { flameFlicker } from './flame';
import { modelsReducedMotion, towards } from './motion';
import { addFlames, finish, shell } from './propShell';
import { LIVELY } from './sceneryLife';
import type { Motion } from './sceneryLife/kinds';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map<string, Promise<THREE.Object3D>>();

/** The model of a piece, loaded once; one that failed is tried again the next time. */
function loadScenery(id: string): Promise<THREE.Object3D> {
  let m = models.get(id);
  if (!m) {
    m = loader.loadAsync(catalogueUrl(`scenery/${id}.glb`)).then(({ scene }) => scene);
    m.catch(() => models.delete(id));
    models.set(id, m);
  }
  return m;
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

/** A piece of scenery standing at the origin, its back to the wall at -z. A door's opens; the others ignore setOpen. */
export async function createScenery(id: string, quality: Quality): Promise<Prop & DoorProp> {
  const model = (await loadScenery(id)).clone();
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const see = (mesh.material as THREE.Material).transparent;
    mesh.castShadow = quality !== 'low' && !see;
    mesh.receiveShadow = !see;
  });
  const { moves = {}, flames = [], flameStyle, light: lamp } = LIVELY[id] ?? {};
  const built = shell([], id);
  built.inner.add(model);
  addFlames(built, flames, flameStyle);
  const parts = Object.entries(moves).map(([name, m]) => {
    const part = model.getObjectByName(`move_${name}`)!;
    return { m, part, rest: part.position.clone() };
  });
  const light: LightAnchor | undefined = lamp && { position: new THREE.Vector3(...lamp.at), color: lamp.color, intensity: lamp.intensity, flicker: lamp.flicker };
  let open = 0;
  let wanted = 0;
  const prop = finish(built, (dt, t) => {
    open = towards(open, wanted, dt / 0.8);
    const still = modelsReducedMotion();
    for (const { m, part, rest } of parts) pose(part, rest, m, still ? 0 : t, open);
    if (light && lamp) light.intensity = lamp.intensity * (1 + (flameFlicker(t) - 1) * lamp.flicker * 2);
  });
  return Object.assign(prop, { light, setOpen: (o: boolean) => void (wanted = o ? 1 : 0) });
}
