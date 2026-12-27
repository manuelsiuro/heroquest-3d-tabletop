// The figures' files (blender/figures/*.py → public/models/*.glb, and the catalogue's creatures):
// loading them, what a rig needs to know of each, and letting them go.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { RigAnim } from '../types';
import { catalogueUrl } from '../../lib/catalogueUrl';
import { CLIPS, FIGURE_IDS } from './figureList';
import { beatOf } from './motion';

export interface FigureAsset {
  scene: THREE.Object3D;
  clips: Record<string, THREE.AnimationClip>;
  /** Top of the head above the ground, base included. */
  height: number;
  baseR: number;
  flare: string;
  /** When the blow of a clip lands (motion.ts). */
  beats: Partial<Record<RigAnim, number>>;
}

const assets = new Map<string, FigureAsset>();
const pending = new Map<string, Promise<void>>();
let loader: GLTFLoader | null = null;

/** A plain id is one of FIGURE_IDS; a catalogue creature's comes with its folder (modelPath in content/catalogue). */
const urlOf = (id: string) => (id.includes('/') ? catalogueUrl(`${id}.glb`) : `${import.meta.env.BASE_URL}models/${id}.glb`);

/** Clips come as absolute poses; the rig layers them, so store each as an offset from the rest pose. */
function toAdditive(clip: THREE.AnimationClip, root: THREE.Object3D): THREE.AnimationClip {
  const q0 = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const tracks: THREE.KeyframeTrack[] = [];
  for (const source of clip.tracks) {
    const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(source.name);
    const node = root.getObjectByName(nodeName);
    if (!node) continue;
    // clips in one file share their key arrays, so work on a copy
    const track = source.clone();
    const v = track.values;
    if (propertyName === 'quaternion') {
      q0.copy(node.quaternion).conjugate();
      for (let i = 0; i < v.length; i += 4) {
        q.fromArray(v, i).premultiply(q0).toArray(v, i);
      }
      tracks.push(track);
    } else if (propertyName === 'position') {
      for (let i = 0; i < v.length; i += 3) {
        v[i] -= node.position.x;
        v[i + 1] -= node.position.y;
        v[i + 2] -= node.position.z;
      }
      tracks.push(track);
    }
    // scale tracks are dropped: no clip scales a bone
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks, THREE.AdditiveAnimationBlendMode);
}

/** The textures a model file's material may carry. */
const texturesOf = (m: THREE.MeshStandardMaterial): THREE.Texture[] => [m.map, m.normalMap, m.aoMap, m.emissiveMap].filter((t) => t !== null);

/** Frees what a loaded model holds on the graphics card: its geometry, materials and textures. */
export function freeModel(model: THREE.Object3D) {
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mat = m.material as THREE.MeshStandardMaterial;
    for (const t of texturesOf(mat)) t.dispose();
    mat.dispose();
  });
}

async function load(id: string): Promise<void> {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(urlOf(id));
  const scene = gltf.scene;
  let info: Record<string, unknown> = {};
  scene.traverse((o) => {
    if (typeof o.userData.height === 'number') info = o.userData;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      for (const t of texturesOf(m.material as THREE.MeshStandardMaterial)) t.anisotropy = 4;
    }
  });
  const clips: Record<string, THREE.AnimationClip> = {};
  for (const c of gltf.animations) clips[c.name] = toAdditive(c, scene);
  for (const name of CLIPS) if (!clips[name]) throw new Error(`${id}.glb has no "${name}" clip`);
  assets.set(id, {
    scene,
    clips,
    height: (info.height as number) ?? 0.8,
    baseR: (info.baseR as number) ?? 0.36,
    flare: (info.flare as string) ?? '#ffb347',
    beats: { attack: beatOf(clips.attack), shoot: beatOf(clips.shoot, 0.55, 0.68), cast: beatOf(clips.cast, 0.4, 0.66) },
  });
}

/** Loads figure models (all of them by default). Resolves when each has loaded or failed. */
export function preloadFigures(ids: readonly string[] = FIGURE_IDS): Promise<void> {
  return Promise.all(
    ids.map((id) => {
      if (assets.has(id)) return Promise.resolve();
      let p = pending.get(id);
      if (!p) {
        p = load(id).catch((e) => {
          pending.delete(id);
          throw e;
        });
        pending.set(id, p);
      }
      return p;
    })
  ).then(() => undefined);
}

/** A figure's model. Call preloadFigures() first (it throws for a figure not loaded). */
export function figureAsset(id: string): FigureAsset {
  const asset = assets.get(id);
  if (!asset) throw new Error(`figure "${id}" is not loaded`);
  return asset;
}

/** Renderer teardown. The models themselves stay in memory, so the next quest starts without a download. */
export function freeFigures() {
  for (const a of assets.values()) freeModel(a.scene);
}

/**
 * Forgets the catalogue creatures a new quest does not need (`ids`: what it does): every floor of the
 * Deep Vaults brings others, and a phone cannot hold them all. Called before a world is built, never during one.
 */
export function forgetCreatures(ids: readonly string[]) {
  for (const [id, a] of assets) {
    if (!id.includes('/') || ids.includes(id)) continue;
    freeModel(a.scene);
    assets.delete(id);
    pending.delete(id);
  }
}
