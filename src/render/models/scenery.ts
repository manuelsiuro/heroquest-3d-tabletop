// The modelled scenery (public/scenery, made by blender/scenery): a piece standing on the board, with what
// moves on it, its flames and its light. The models are loaded once each and copied.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { catalogueUrl } from '../../lib/catalogueUrl';
import { smooth01 } from '../../lib/math';
import type { DoorProp, LightAnchor, Prop, Quality } from '../types';
import { flameFlicker, type FlameSpec, type FlameStyle } from './flame';
import { modelsReducedMotion, towards } from './motion';
import { addFlames, finish, shell } from './propShell';

/** How a moving part goes: round and round an axis, to and fro about it, or along the floor and back (a saw). */
type Motion =
  | { turn: 'y' | 'z'; speed: number }
  | { swing: 'x' | 'z'; reach: number; period: number }
  | { slide: number; period: number; spin: number }
  /** A door's leaf: how far it turns when opened. */
  | { opens: number };

interface Lively {
  /** By moving part (the `move` of blender/lib/piece.py). */
  moves?: Record<string, Motion>;
  flames?: FlameSpec[];
  flameStyle?: FlameStyle;
  light?: { at: [number, number, number]; color: number; intensity: number; flicker: number };
}

/** The wick of a candle at x, y, z. */
const wick = (x: number, y: number, z: number): FlameSpec => ({ x, y, z, w: 0.035, h: 0.075, seed: x * 7 + z * 3 });
const COG = 0.24; // the speed of a gear's rim, in tiles a second

/** What the pieces do beside standing there. */
const LIVELY: Record<string, Lively> = {
  skull_pillar: { flames: [wick(0, 0.182, 0.3), wick(0.117, 0.212, 0.276), wick(-0.13, 0.216, 0.27)], light: { at: [0, 0.45, 0.85], color: 0xffb060, intensity: 0.45, flicker: 0.35 } },
  feast_table: { flames: [wick(-0.7, 0.703, -0.12)], light: { at: [-0.7, 0.85, -0.12], color: 0xffc27a, intensity: 1, flicker: 0.35 } },
  hearth_great: {
    flames: [
      { x: -0.18, y: 0.14, z: -0.04, w: 0.2, h: 0.3, seed: 1 },
      { x: 0.04, y: 0.16, z: -0.1, w: 0.26, h: 0.4, seed: 2 },
      { x: 0.22, y: 0.14, z: -0.02, w: 0.18, h: 0.26, seed: 3 },
    ],
    light: { at: [0, 0.55, 0.7], color: 0xff8a3a, intensity: 1.8, flicker: 0.6 },
  },
  orrery: {
    moves: { arm1: { turn: 'y', speed: 0.5 }, arm2: { turn: 'y', speed: 0.31 }, arm3: { turn: 'y', speed: 0.2 }, arm4: { turn: 'y', speed: 0.11 } },
    light: { at: [0, 1.4, 0.2], color: 0xffc85a, intensity: 0.7, flicker: 0.05 },
  },
  anvil_block: { light: { at: [0.5, 0.85, 0.3], color: 0xff7a2a, intensity: 0.3, flicker: 0.15 } },
  gear_train: { moves: { gear1: { turn: 'z', speed: COG / 0.4 }, gear2: { turn: 'z', speed: -COG / 0.26 }, gear3: { turn: 'z', speed: COG / 0.2 } } },
  root_altar: { flames: [wick(0.3, 0.553, 0.02), wick(-0.33, 0.533, 0.04)], light: { at: [0, 1.15, 0.45], color: 0xffb870, intensity: 0.5, flicker: 0.35 } },
  crystal_giant: { light: { at: [0, 0.75, 0.9], color: 0x4fb4ff, intensity: 0.7, flicker: 0.04 } },
  giant_clam: { light: { at: [0, 0.75, 0.75], color: 0xffe2c4, intensity: 0.25, flicker: 0.04 } },
  hanging_lantern: { moves: { swing: { swing: 'z', reach: 0.05, period: 3.6 } }, light: { at: [0, 1.5, 0], color: 0xffa850, intensity: 2, flicker: 0.25 } },
  door_crypt: { moves: { leaf: { opens: -(85 * Math.PI) / 180 } } },
  spear_saw: { moves: { saw: { slide: 0.27, period: 2.6, spin: 9 } } },
  use_gong: { moves: { swing: { swing: 'x', reach: 0.05, period: 2.7 } } },
};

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

/** Moves `part` as `m` says at time `t`. */
function pose(part: THREE.Object3D, m: Motion, t: number, open: number) {
  if ('turn' in m) part.rotation[m.turn] = t * m.speed;
  else if ('swing' in m) part.rotation[m.swing] = Math.sin((t / m.period) * TAU) * m.reach;
  else if ('slide' in m) {
    part.position.x = Math.sin((t / m.period) * TAU) * m.slide;
    part.rotation.z = -t * m.spin;
  } else part.rotation.y = smooth01(open) * m.opens;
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
  const parts = Object.entries(moves).map(([name, m]) => ({ m, part: model.getObjectByName(`move_${name}`)! }));
  const light: LightAnchor | undefined = lamp && { position: new THREE.Vector3(...lamp.at), color: lamp.color, intensity: lamp.intensity, flicker: lamp.flicker };
  let open = 0;
  let wanted = 0;
  const prop = finish(built, (dt, t) => {
    open = towards(open, wanted, dt / 0.8);
    const still = modelsReducedMotion();
    for (const { m, part } of parts) pose(part, m, still ? 0 : t, open);
    if (light && lamp) light.intensity = lamp.intensity * (1 + (flameFlicker(t) - 1) * lamp.flicker * 2);
  });
  return Object.assign(prop, { light, setOpen: (o: boolean) => void (wanted = o ? 1 : 0) });
}
