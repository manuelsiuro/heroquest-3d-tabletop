// Figures modelled in Blender (blender/figures/*.py → public/models/*.glb):
// loading, and the Rig that plays them. A model carries its mesh, textures,
// skeleton and clips (idle, walk, attack, shoot, cast, hit, death, cheer); the
// base, the hit flash, the ash dissolve, the highlight ring, the contact shadow
// and the boss aura are added here.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { FigureLook, Rig, RigAnim, RigOptions } from '../types';
import { CLIPS, FIGURE_IDS } from './figureList';
import { catalogueUrl } from '../../lib/catalogueUrl';
import { beatOf, lungeAt, STRIKE_AT } from './motion';
import { clamp01, rng } from '../../lib/math';
import { canvasTexture, radialCanvas } from '../canvas';

interface Asset {
  scene: THREE.Object3D;
  clips: Record<string, THREE.AnimationClip>;
  /** Top of the head above the ground, base included. */
  height: number;
  baseR: number;
  flare: string;
  /** When the blow of a clip lands (motion.ts). */
  beats: Partial<Record<RigAnim, number>>;
}

const assets = new Map<string, Asset>();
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
  const out = new THREE.AnimationClip(clip.name, clip.duration, tracks, THREE.AdditiveAnimationBlendMode);
  return out;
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
      const mat = m.material as THREE.MeshStandardMaterial;
      for (const t of [mat.map, mat.normalMap, mat.aoMap, mat.emissiveMap]) if (t) t.anisotropy = 4;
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

// ---------------------------------------------------------------- shared textures

let softTex: THREE.CanvasTexture | null = null;
let shadowTex: THREE.CanvasTexture | null = null;
let planeGeo: THREE.PlaneGeometry | null = null;

const radial = (stops: Array<[number, string]>) => canvasTexture(radialCanvas(stops));
const getSoftTex = () =>
  (softTex ??= radial([
    [0, 'rgba(255,255,255,1)'],
    [0.25, 'rgba(255,255,255,0.55)'],
    [1, 'rgba(255,255,255,0)'],
  ]));
const getShadowTex = () =>
  (shadowTex ??= radial([
    [0, 'rgba(0,0,0,0.75)'],
    [0.55, 'rgba(0,0,0,0.5)'],
    [1, 'rgba(0,0,0,0)'],
  ]));
const getPlane = () => (planeGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));

/**
 * Renderer teardown: frees what the models hold on the graphics card. The models
 * themselves stay in memory, so the next quest starts without a download.
 */
export function disposeFigureCache() {
  softTex?.dispose();
  shadowTex?.dispose();
  planeGeo?.dispose();
  softTex = shadowTex = null;
  planeGeo = null;
  for (const a of assets.values()) freeAsset(a);
}

function freeAsset(a: Asset) {
  a.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mat = m.material as THREE.MeshStandardMaterial;
    for (const t of [mat.map, mat.normalMap, mat.aoMap, mat.emissiveMap]) t?.dispose();
    mat.dispose();
  });
}

/**
 * Forgets the catalogue creatures a new quest does not need (`ids`: what it does): every floor of the
 * Deep Vaults brings others, and a phone cannot hold them all. Called before a world is built, never during one.
 */
export function forgetCreatures(ids: readonly string[]) {
  for (const [id, a] of assets) {
    if (!id.includes('/') || ids.includes(id)) continue;
    freeAsset(a);
    assets.delete(id);
    pending.delete(id);
  }
}

// ---------------------------------------------------------------- shader patch: flash, rim, ash dissolve

interface RigUniforms {
  uDissolve: { value: number };
  uFlash: { value: THREE.Color };
  uRim: { value: THREE.Color };
  uGlow: { value: number };
  uOrigin: { value: THREE.Vector3 };
  uHeight: { value: number };
  /** The stage light: fill on the figure's own colours, rim along its upper edges. */
  uFill: { value: number };
  uStage: { value: THREE.Color };
  /** The ring round the base: its colour, radius, and whether it is notched (a foe's). */
  uSide: { value: THREE.Color };
  uSideR: { value: number };
  uNotch: { value: number };
  [k: string]: THREE.IUniform;
}

const FRAG_HEAD = /* glsl */ `
uniform float uDissolve;
uniform vec3 uFlash;
uniform vec3 uRim;
uniform float uGlow;
uniform vec3 uOrigin;
uniform float uHeight;
uniform float uFill;
uniform vec3 uStage;
uniform vec3 uSide;
uniform float uSideR;
uniform float uNotch;
varying vec3 vRigPos;
float rigHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rigNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rigHash(i), rigHash(i + vec3(1,0,0)), f.x), mix(rigHash(i + vec3(0,1,0)), rigHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(rigHash(i + vec3(0,0,1)), rigHash(i + vec3(1,0,1)), f.x), mix(rigHash(i + vec3(0,1,1)), rigHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

// the figure holds its last pose while it burns away, so world space is steady enough for the noise
const FRAG_DISCARD = /* glsl */ `
float rigEdge = 0.0;
float rigChar = 0.0;
if (uDissolve > 0.0) {
  vec3 lp = vRigPos - uOrigin;
  float n = rigNoise(lp * 16.0) * 0.55 + rigNoise(lp * 37.0) * 0.25 + rigNoise(lp * 6.0) * 0.2;
  float h = clamp(lp.y / uHeight, 0.0, 1.0);
  float v = n * 0.62 + (1.0 - h) * 0.38;
  float th = uDissolve * 1.12 - 0.04;
  if (v < th) discard;
  rigEdge = 1.0 - smoothstep(0.0, 0.028, v - th);
  rigChar = 1.0 - smoothstep(0.0, 0.18, v - th);
}
`;

const FRAG_EMIT = /* glsl */ `
totalEmissiveRadiance *= uGlow;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.026, 0.024), rigChar);
{
  float rigFres = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  // the base under the figure does not flash
  float rigAbove = smoothstep(0.055, 0.09, vRigPos.y - uOrigin.y);
  totalEmissiveRadiance += (uRim * rigFres * rigFres * rigFres + uFlash * (0.35 + 0.65 * rigFres)) * rigAbove;
  // the stage light: a fill on its own colours, and a rim along the edges turned up (view space)
  float rigUp = smoothstep(-0.15, 0.85, normal.y);
  totalEmissiveRadiance += ((diffuseColor.rgb + 0.012) * uFill * (0.45 + 0.55 * rigUp) + uStage * rigFres * rigFres * rigUp) * rigAbove * (1.0 - rigChar);
  // the ring round its base, notched on a foe
  vec2 rigP = vRigPos.xz - uOrigin.xz;
  float rigR = length(rigP) / uSideR;
  float rigRing = smoothstep(0.8, 0.85, rigR) * (1.0 - rigAbove);
  rigRing *= mix(1.0, smoothstep(-0.55, -0.35, sin(atan(rigP.y, rigP.x) * 8.0)), uNotch);
  totalEmissiveRadiance += uSide * rigRing * (1.0 - rigChar);
}
totalEmissiveRadiance += vec3(1.0, 0.42, 0.1) * rigEdge * 3.2;
`;

function patch(m: THREE.MeshStandardMaterial, U: RigUniforms) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader =
      'varying vec3 vRigPos;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vRigPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader =
      FRAG_HEAD +
      sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + FRAG_DISCARD)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_EMIT);
  };
  m.customProgramCacheKey = () => 'ashen-figure-2';
}

const HL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const HL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAmt; uniform float uTime; uniform float uDash; uniform float uR;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float d = (r - uR) / 0.035;
  float core = exp(-d * d * 2.5);
  float halo = exp(-pow((r - uR) / 0.16, 2.0)) * 0.45;
  float a = atan(p.y, p.x);
  float dash = mix(1.0, 0.45 + 0.55 * step(0.0, sin(a * 9.0 + uTime * 2.4)), uDash);
  float inner = smoothstep(uR - 0.25, uR, r) * (r < uR ? 0.25 : 0.0);
  float v = (core * dash + halo + inner) * uAmt;
  if (v < 0.003) discard;
  gl_FragColor = vec4(uColor * v, v);
}
`;

// ---------------------------------------------------------------- the rig

const DISSOLVE = 1.0;
/** How far a figure drives forward into a blow, in tiles. */
const LUNGE = 0.2;
const TINT = new THREE.Color();
const ASH_COUNT = 48;

export type FigureStyle = 'hero' | 'monster' | 'companion';

class GltfRig implements Rig {
  root = new THREE.Group();
  height: number;
  private scaleG = new THREE.Group();
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private idle: THREE.AnimationAction;
  private walk: THREE.AnimationAction;
  private shot: THREE.AnimationAction | null = null;
  private mats: THREE.MeshStandardMaterial[] = [];
  private meshes: THREE.Mesh[] = [];
  private owned: Array<{ dispose(): void }> = [];
  private U: RigUniforms;
  private anim: RigAnim | null = null;
  private animT = 0;
  private animDur = 0;
  private walkW = 0;
  private moving = false;
  private dead = false;
  /** Lying down, not dead: the death clip held at its end. */
  private down = false;
  private fall: THREE.AnimationAction | null = null;
  private highlight: 0 | 1 | 2 = 0;
  private hlMat: THREE.ShaderMaterial;
  private hlMesh: THREE.Mesh;
  private flare: THREE.Sprite;
  private flareMat: THREE.SpriteMaterial;
  private aura?: { sprite: THREE.Sprite; ground: THREE.Mesh; base: number };
  private ash?: { points: THREE.Points; vel: Float32Array; seed: Float32Array };
  private shadow: THREE.Mesh;
  private seedPhase: number;
  private flash = 0;
  /** The colour of the next flash (a hit flashes red; `pulse` picks another). */
  private flashCol = new THREE.Color(1.25, 0.1, 0.05);
  /** The rim the figure always has (a boss's ember rim), before any tint. */
  private baseRim = new THREE.Color(0, 0, 0);
  private bodyH: number;
  /** Where a blow pushed it, off its tile's centre (world space), and how fast it slides. */
  private push = new THREE.Vector2();
  private pushV = new THREE.Vector2();

  constructor(private asset: Asset, private opts: RigOptions, style: FigureStyle) {
    const r = rng(opts.seed * 7919 + 13);
    this.seedPhase = r() * Math.PI * 2;
    const scale = (opts.boss ? 1.25 : 1) * (style === 'monster' ? 0.97 + r() * 0.06 : 1);
    this.bodyH = asset.height;
    this.height = asset.height * scale;
    this.root.name = 'rig';
    this.scaleG.scale.setScalar(scale);
    this.root.add(this.scaleG);

    this.U = {
      uDissolve: { value: 0 },
      uFlash: { value: new THREE.Color(0, 0, 0) },
      uRim: { value: new THREE.Color(0, 0, 0) },
      uGlow: { value: 1 },
      uOrigin: { value: new THREE.Vector3() },
      uHeight: { value: asset.height * scale },
      uFill: { value: 0 },
      uStage: { value: new THREE.Color(0, 0, 0) },
      uSide: { value: new THREE.Color(0, 0, 0) },
      uSideR: { value: asset.baseR * scale },
      uNotch: { value: 0 },
    };
    if (opts.boss) this.U.uRim.value.set('#ff6a1a').multiplyScalar(0.25);
    this.baseRim.copy(this.U.uRim.value);

    this.model = SkeletonUtils.clone(asset.scene);
    this.scaleG.add(this.model);
    // monsters of one kind differ a little in tone
    const tint = style === 'monster' && !opts.boss ? new THREE.Color().setRGB(0.9 + r() * 0.16, 0.9 + r() * 0.16, 0.9 + r() * 0.16) : null;
    this.model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (tint) m.color.multiply(tint);
      if (opts.quality === 'low') m.normalMap = null;
      if (opts.boss) m.emissiveIntensity *= 1.35;
      patch(m, this.U);
      mesh.material = m;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.mats.push(m);
      this.meshes.push(mesh);
    });
    // A posed figure leaves its rest-pose bounds (and the packed positions are not in tiles),
    // so each mesh is culled by one generous sphere round the whole figure, given in the
    // mesh's own space: off-screen figures are neither skinned nor drawn.
    this.root.updateMatrixWorld(true);
    const reach = Math.max(this.height * 1.1, asset.baseR * 2.4);
    for (const mesh of this.meshes) {
      const toMesh = new THREE.Matrix4().copy(mesh.matrixWorld).invert().multiply(this.root.matrixWorld);
      (mesh as THREE.SkinnedMesh).boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), reach).applyMatrix4(toMesh);
    }

    this.mixer = new THREE.AnimationMixer(this.model);
    this.idle = this.mixer.clipAction(asset.clips.idle);
    this.idle.time = (this.seedPhase / (Math.PI * 2)) * asset.clips.idle.duration;
    this.idle.play();
    this.walk = this.mixer.clipAction(asset.clips.walk);
    this.walk.setEffectiveWeight(0);
    this.walk.play();

    // contact shadow
    const shMat = new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, depthWrite: false, opacity: 0.85 });
    this.owned.push(shMat);
    this.shadow = new THREE.Mesh(getPlane(), shMat);
    this.shadow.scale.setScalar(asset.baseR * 2.9);
    this.shadow.position.y = 0.002;
    this.shadow.renderOrder = -1;
    this.scaleG.add(this.shadow);

    // highlight ring
    this.hlMat = new THREE.ShaderMaterial({
      vertexShader: HL_VERT,
      fragmentShader: HL_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color('#ffc864') },
        uAmt: { value: 0 },
        uTime: { value: 0 },
        uDash: { value: 0 },
        uR: { value: 0.7 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.owned.push(this.hlMat);
    this.hlMesh = new THREE.Mesh(getPlane(), this.hlMat);
    this.hlMesh.scale.setScalar(((asset.baseR + 0.03) / 0.7) * 2);
    this.hlMesh.position.y = 0.006;
    this.hlMesh.visible = false;
    this.hlMesh.renderOrder = 2;
    this.scaleG.add(this.hlMesh);

    // casting flare at the model's focus bone
    this.flareMat = new THREE.SpriteMaterial({
      map: getSoftTex(),
      color: new THREE.Color(asset.flare),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      toneMapped: false,
    });
    this.owned.push(this.flareMat);
    this.flare = new THREE.Sprite(this.flareMat);
    this.flare.visible = false;
    const focus = this.model.getObjectByName('focus');
    if (focus) focus.add(this.flare);
    else {
      this.flare.position.set(0, asset.height * 0.7, 0.1);
      this.scaleG.add(this.flare);
    }

    if (opts.boss) {
      const am = new THREE.SpriteMaterial({
        map: getSoftTex(),
        color: new THREE.Color('#ff6a1a'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.22,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(am);
      sprite.scale.set(asset.height * 1.5, asset.height * 1.9, 1);
      sprite.position.set(0, asset.height * 0.55, -0.12);
      sprite.renderOrder = -2;
      this.scaleG.add(sprite);
      const gm = new THREE.MeshBasicMaterial({
        map: getSoftTex(),
        color: new THREE.Color('#ff5a10'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.22,
        toneMapped: false,
      });
      const ground = new THREE.Mesh(getPlane(), gm);
      ground.scale.setScalar(asset.baseR * 3.6);
      ground.position.y = 0.004;
      this.scaleG.add(ground);
      this.owned.push(am, gm);
      this.aura = { sprite, ground, base: 0.22 };
    }
    if (opts.look) this.dress(opts.look);
  }

  /**
   * A variant's look (only variants and the captive have one): its colour, size, rim and gear. The gear takes the
   * figure's own shader (hit flash, rim, ash dissolve) on copies of its materials.
   */
  private dress(look: FigureLook) {
    const tint = new THREE.Color(look.tint);
    for (const m of this.mats) m.color.multiply(tint);
    this.scaleG.scale.multiplyScalar(look.scale);
    this.height *= look.scale;
    this.U.uHeight.value *= look.scale;
    this.U.uSideR.value *= look.scale;
    if (look.rim) {
      this.baseRim.add(TINT.set(look.rim).multiplyScalar(0.18));
      this.U.uRim.value.copy(this.baseRim);
    }
    if (!look.gear) return;
    this.root.updateMatrixWorld(true);
    const toFigure = this.scaleG.matrixWorld.clone().invert();
    const joint = new THREE.Vector3();
    for (const g of look.gear(this.opts.quality)) {
      const bone = this.model.getObjectByName(g.bone);
      if (!bone) continue;
      // where the gear sits in the figure's space, then the same in the bone's own space
      bone.getWorldPosition(joint).applyMatrix4(toFigure);
      const [rx, ry, rz] = g.rot ?? [0, 0, 0];
      const inFigure = new THREE.Matrix4().compose(
        joint.clone().add(new THREE.Vector3(...g.at)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
      );
      const boneInFigure = toFigure.clone().multiply(bone.matrixWorld);
      g.object.matrixAutoUpdate = false;
      g.object.matrix.copy(boneInFigure.invert().multiply(inFigure));
      g.object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = (mesh.material as THREE.MeshStandardMaterial).clone();
        patch(m, this.U);
        mesh.material = m;
        // castShadow stays as instance() set it (a glowing part casts none)
        this.mats.push(m);
        this.meshes.push(mesh);
      });
      bone.add(g.object);
    }
  }

  setReducedMotion(v: boolean) {
    this.opts = { ...this.opts, reducedMotion: v };
  }

  setDown(down: boolean) {
    if (this.dead || this.down === down) return;
    this.down = down;
    this.fall?.fadeOut(0.45);
    this.fall = null;
    if (!down) return;
    this.shot?.stop();
    this.shot = this.anim = null;
    this.moving = false;
    this.fall = this.mixer.clipAction(this.asset.clips.death);
    this.fall.reset();
    this.fall.setLoop(THREE.LoopOnce, 1);
    this.fall.clampWhenFinished = true;
    this.fall.play();
  }

  play(anim: RigAnim): number {
    if (this.dead || (this.down && anim !== 'death')) return 0;
    if (this.down) {
      // already on the ground: only the ash is left
      this.dead = true;
      this.anim = 'death';
      this.animT = this.animDur = 0.01;
      return DISSOLVE;
    }
    const clip = this.asset.clips[anim];
    let dur = clip.duration;
    if (this.opts.reducedMotion && anim === 'cheer') dur *= 0.75;
    this.shot?.stop();
    const a = this.mixer.clipAction(clip);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = anim === 'death';
    a.timeScale = clip.duration / dur;
    a.play();
    this.shot = a;
    this.anim = anim;
    this.animT = 0;
    this.animDur = dur;
    if (anim === 'hit') {
      this.flash = 1;
      this.flashCol.setRGB(1.25, 0.1, 0.05);
    }
    if (anim === 'death') {
      this.dead = true;
      this.moving = false;
      return dur + DISSOLVE;
    }
    return dur;
  }

  beat(anim: RigAnim): number {
    return this.asset.beats[anim] ?? STRIKE_AT;
  }

  knock(x: number, z: number) {
    if (this.opts.reducedMotion) return;
    // the spring in slide() peaks a little past a third of a pace per unit of speed
    this.pushV.set(x, z).multiplyScalar(26);
  }

  /** The figure off its tile's centre: driving into its own blow, or pushed by another's. */
  private slide(dt: number) {
    const p = this.scaleG.position;
    if (this.opts.reducedMotion) {
      this.push.set(0, 0);
      this.pushV.set(0, 0);
      p.set(0, 0, 0);
      return;
    }
    if (this.pushV.lengthSq() + this.push.lengthSq() > 1e-7) {
      // a stiff, well damped spring back to the centre, in short steps so a slow frame stays stable
      for (let left = dt; left > 0; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        this.pushV.addScaledVector(this.push, -140 * h).multiplyScalar(Math.max(0, 1 - 17 * h));
        this.push.addScaledVector(this.pushV, h);
      }
    }
    const a = this.root.rotation.y;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const drive = this.anim === 'attack' ? LUNGE * lungeAt(this.animT / this.animDur, this.beat('attack')) : 0;
    p.set(c * this.push.x - s * this.push.y, 0, s * this.push.x + c * this.push.y + drive);
  }

  setStageLight(fill: number, rim: THREE.ColorRepresentation, rimAmount: number) {
    this.U.uFill.value = fill;
    this.U.uStage.value.set(rim).multiplyScalar(rimAmount);
  }

  setSide(side: 'friend' | 'foe', color: THREE.ColorRepresentation) {
    this.U.uSide.value.set(color).multiplyScalar(side === 'foe' ? 0.75 : 0.6);
    this.U.uNotch.value = side === 'foe' ? 1 : 0;
  }

  setTint(color: THREE.ColorRepresentation | null, amount = 1) {
    const u = this.U.uRim.value.copy(this.baseRim);
    if (color !== null && amount > 0) u.add(TINT.set(color).multiplyScalar(amount));
  }

  pulse(color: THREE.ColorRepresentation, strength = 1) {
    if (this.dead) return;
    this.flash = 1;
    this.flashCol.set(color).multiplyScalar(strength);
  }

  setMoving(moving: boolean) {
    if (!this.dead) this.moving = moving;
  }

  setHighlight(mode: 0 | 1 | 2) {
    this.highlight = mode;
    this.hlMesh.visible = mode !== 0 && !this.dead;
    const u = this.hlMat.uniforms;
    if (mode === 1) {
      (u.uColor.value as THREE.Color).set('#ffc864').multiplyScalar(1.3);
      u.uDash.value = 0;
    } else if (mode === 2) {
      (u.uColor.value as THREE.Color).set('#ff3b2a').multiplyScalar(1.4);
      u.uDash.value = 1;
    }
  }

  update(dt: number, time: number) {
    const reduced = !!this.opts.reducedMotion;
    const ph = this.seedPhase;
    dt = Math.min(dt, 0.1);

    let t01 = 0;
    if (this.anim) {
      this.animT += dt;
      t01 = this.animT / this.animDur;
      if (this.anim !== 'death' && t01 >= 1) {
        this.anim = null;
        t01 = 0;
      }
    }

    // idle under everything, the walk blended in while moving, the one-shot on top
    const target = this.moving ? 1 : 0;
    this.walkW += (target - this.walkW) * Math.min(1, dt * 8);
    if (this.walkW < 0.001) this.walkW = 0;
    this.idle.setEffectiveWeight(reduced || this.dead || this.down ? 0 : 1 - this.walkW * 0.6);
    this.walk.setEffectiveWeight(this.walkW);
    this.walk.timeScale = 0.4 + 0.6 * this.walkW;
    this.mixer.update(dt);

    this.flash = Math.max(0, this.flash - dt / 0.3);
    const f = this.flash * this.flash;
    this.U.uFlash.value.copy(this.flashCol).multiplyScalar(f);

    let glow = 1;
    let flareAmt = 0;
    if (this.anim === 'cast') {
      const k = Math.sin(clamp01(t01) * Math.PI);
      glow += k * 1.6;
      flareAmt = k;
    }
    if (this.opts.boss && !reduced) glow *= 1 + Math.sin(time * 2.1 + ph) * 0.12;
    this.U.uGlow.value = glow;
    this.flare.visible = flareAmt > 0.01;
    if (this.flare.visible) {
      this.flareMat.opacity = flareAmt;
      this.flare.scale.setScalar((0.09 + flareAmt * 0.13) * (reduced ? 1 : 1 + Math.sin(time * 30) * 0.05));
    }

    if (this.highlight) {
      const u = this.hlMat.uniforms;
      u.uTime.value = reduced ? 0 : time;
      u.uAmt.value = this.highlight === 2 && !reduced ? 0.75 + Math.sin(time * 6) * 0.35 : this.highlight === 1 && !reduced ? 0.9 + Math.sin(time * 2) * 0.1 : 0.9;
    }

    if (this.aura) {
      const p = reduced ? 0 : Math.sin(time * 1.7 + ph);
      (this.aura.sprite.material as THREE.SpriteMaterial).opacity = this.aura.base * (1 + p * 0.25) * (1 - this.U.uDissolve.value);
      (this.aura.ground.material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 + p * 0.2) * (1 - this.U.uDissolve.value);
    }

    // death, then ash
    if (this.dead && this.anim === 'death') {
      const dIn = this.animT - this.animDur;
      if (dIn > 0) {
        const d = clamp01(dIn / DISSOLVE);
        if (this.U.uDissolve.value === 0) this.startAsh();
        this.U.uDissolve.value = Math.max(0.001, d);
        (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - d);
        this.updateAsh(dt, d);
        if (d >= 1) {
          this.root.visible = false;
          this.anim = null;
        }
      }
    }

    this.slide(dt);
    this.scaleG.getWorldPosition(this.U.uOrigin.value);
  }

  private startAsh() {
    this.hlMesh.visible = false;
    this.meshes.forEach((m) => (m.castShadow = false));
    const n = this.opts.quality === 'low' ? ASH_COUNT / 2 : ASH_COUNT;
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const r = rng(this.opts.seed + 99);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.16;
      pos[i * 3] = Math.cos(a) * d;
      pos[i * 3 + 1] = 0.06 + r() * this.bodyH * 0.75;
      pos[i * 3 + 2] = Math.sin(a) * d;
      vel[i * 3] = (r() - 0.5) * 0.12;
      vel[i * 3 + 1] = 0.12 + r() * 0.3;
      vel[i * 3 + 2] = (r() - 0.5) * 0.12;
      seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      map: getSoftTex(),
      color: new THREE.Color('#ff9a4a'),
      size: 0.05,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 1,
      toneMapped: false,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    this.scaleG.add(points);
    this.owned.push(g, m);
    this.ash = { points, vel, seed };
  }

  private updateAsh(dt: number, d: number) {
    if (!this.ash) return;
    const pos = this.ash.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      arr[i * 3] += this.ash.vel[i * 3] * dt;
      arr[i * 3 + 1] += this.ash.vel[i * 3 + 1] * dt;
      arr[i * 3 + 2] += this.ash.vel[i * 3 + 2] * dt;
      this.ash.vel[i * 3] += Math.sin(d * 9 + this.ash.seed[i] * 20) * dt * 0.08;
    }
    pos.needsUpdate = true;
    const m = this.ash.points.material as THREE.PointsMaterial;
    m.opacity = Math.sin(Math.min(1, d * 1.15) * Math.PI) * 0.95;
    m.color.setRGB(1, 0.6 - d * 0.35, 0.29 - d * 0.2);
  }

  dispose() {
    this.root.removeFromParent();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    // the geometry and textures belong to the shared model: only this figure's own things go
    this.model.traverse((o) => {
      const sk = (o as THREE.SkinnedMesh).skeleton;
      if (sk) sk.dispose();
    });
    this.mats.forEach((m) => m.dispose());
    this.mats.length = 0;
    this.owned.forEach((o) => o.dispose());
    this.owned.length = 0;
  }
}

/** A figure from its loaded model. Call preloadFigures() first (it throws for a figure not loaded). */
export function createGltfRig(id: string, opts: RigOptions, style: FigureStyle): Rig {
  const asset = assets.get(id);
  if (!asset) throw new Error(`figure "${id}" is not loaded`);
  const rig = new GltfRig(asset, opts, style);
  rig.update(0, 0);
  return rig;
}
