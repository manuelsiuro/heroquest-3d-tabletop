// The little stage a model is shown on: its pedestal, lights and camera, and the loop that draws them.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { EliteTrait } from '../../src/engine/types';
import { createEliteAura, type AuraProp } from '../../src/render/models/eliteAura';
import { BOARD_RENDER_ORDER } from '../../src/render/models/kit';
import type { Quality } from '../../src/render/types';
import type { BuiltPreview } from './previewModels';

const ELITE_TINT: Record<EliteTrait, string> = {
  burning: '#ff5a1a',
  armoured: '#7fa8ff',
  swift: '#bfffe8',
  vampiric: '#d01430',
};

export type PreviewView = 'iso' | 'front' | 'top';

/** Read at every frame, so the owner may change it at any time. */
export interface StageMotion {
  spin: boolean;
  paused: boolean;
}

export interface PreviewStage {
  /** The model on show; its parts are worked through it. */
  readonly shown: BuiltPreview | null;
  /** Puts a model on the pedestal. The camera only moves when `key` is another one than last time. */
  show(built: BuiltPreview, key: string, view: PreviewView): void;
  /** Takes the model away and disposes of it. */
  clear(): void;
  frame(view: PreviewView): void;
  /** An elite foe's glow round the figure on show, and its tint. */
  setAura(trait: EliteTrait | null, quality: Quality): void;
  dispose(): void;
}

type Owned = Array<{ dispose(): void }>;

/** An obsidian slab with a brass rim, and the outline of one game tile. */
function buildPedestal(ped: THREE.Group): Owned {
  const owned: Owned = [];
  const slabGeo = new THREE.CylinderGeometry(1.5, 1.62, 0.14, 48);
  const slabMat = new THREE.MeshStandardMaterial({ color: '#241f1a', roughness: 0.88, metalness: 0.08 });
  owned.push(slabGeo, slabMat);
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.y = -0.07;
  slab.receiveShadow = true;
  // As the board, so that what is cut into the floor (pit, exit stairs, chasm) cuts into the pedestal too
  slab.renderOrder = BOARD_RENDER_ORDER;
  ped.add(slab);

  const rimGeo = new THREE.TorusGeometry(1.51, 0.022, 12, 64);
  const rimMat = new THREE.MeshStandardMaterial({ color: '#9c7d4d', metalness: 0.72, roughness: 0.36 });
  owned.push(rimGeo, rimMat);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.004;
  rim.renderOrder = BOARD_RENDER_ORDER + 1;
  ped.add(rim);

  const tile = new THREE.BoxGeometry(1, 0.002, 1);
  const tileGeo = new THREE.EdgesGeometry(tile);
  tile.dispose();
  const tileMat = new THREE.LineBasicMaterial({ color: '#8d7652', transparent: true, opacity: 0.38 });
  owned.push(tileGeo, tileMat);
  const tileBorder = new THREE.LineSegments(tileGeo, tileMat);
  tileBorder.position.y = 0.002;
  ped.add(tileBorder);

  // Two tiles across
  const ringGeo = new THREE.RingGeometry(0.99, 1.005, 48);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#6b5a42', transparent: true, opacity: 0.25, side: THREE.DoubleSide });
  owned.push(ringGeo, ringMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.0015;
  ped.add(ring);
  return owned;
}

function addLights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight('#c4b8cc', '#2a2018', 0.72));
  const key = new THREE.DirectionalLight('#ffdfba', 1.45);
  key.position.set(3.2, 5.5, 4.0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#7fa4d4', 0.42);
  rim.position.set(-3, 2.5, -3);
  scene.add(rim);
}

function frameCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, obj: THREE.Object3D, view: PreviewView): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(1.1, 0.9, 1.1));
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(0.45, size.length() * 0.5);
  const dist = Math.max(1.55, (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2)) * 0.98);
  controls.target.copy(center);
  camera.position.copy(center);
  if (view === 'top') camera.position.add(new THREE.Vector3(0, dist * 1.15, dist * 0.16));
  else if (view === 'front') camera.position.add(new THREE.Vector3(0, size.y * 0.32 + 0.3, dist * 1.05));
  else camera.position.add(new THREE.Vector3(dist * 0.62, dist * 0.52, dist * 0.78));
  controls.update();
}

/** Draws in `canvas` at the size of `box`. Throws where there is no WebGL. */
export function createPreviewStage(canvas: HTMLCanvasElement, box: HTMLElement, motion: Readonly<StageMotion>): PreviewStage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c0b0a');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
  roomEnv.dispose();
  pmrem.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = 0.28;
  addLights(scene);

  const camera = new THREE.PerspectiveCamera(36, 1.4, 0.08, 40);
  camera.position.set(1.6, 1.4, 2.0);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 0.9;
  controls.maxDistance = 8;
  controls.maxPolarAngle = Math.PI * 0.49;
  let dragging = false;
  controls.addEventListener('start', () => { dragging = true; });
  controls.addEventListener('end', () => { dragging = false; });

  // The model's own light, if it has one (a flame, a glow)
  const accent = new THREE.PointLight('#ff9a4a', 0, 5, 1.8);
  const pedestal = new THREE.Group();
  const pedestalOwned = buildPedestal(pedestal);
  const holder = new THREE.Group();
  scene.add(accent, pedestal, holder);

  let shown: BuiltPreview | null = null;
  let aura: AuraProp | null = null;
  let framed: string | null = null;

  const resize = () => {
    const r = box.getBoundingClientRect();
    const w = Math.max(80, Math.round(r.width));
    const h = Math.max(80, Math.round(r.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(box);

  const timer = new THREE.Timer();
  let raf = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (document.hidden || motion.paused) return;
    timer.update(now);
    const dt = Math.min(0.2, Math.max(0, timer.getDelta()));
    const t = timer.getElapsed();
    shown?.update?.(dt, t);
    aura?.update?.(dt, t);
    if (shown?.light) {
      const { light } = shown;
      const flicker = 1 + Math.sin(t * 9.3) * 0.08 * light.flicker;
      accent.color.setHex(light.color);
      accent.intensity = light.intensity * 2.4 * flicker;
      accent.position.copy(light.position).applyMatrix4(holder.matrixWorld);
    }
    if (motion.spin && !dragging && shown) holder.rotation.y += dt * 0.42;
    controls.update();
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  const stage: PreviewStage = {
    get shown() {
      return shown;
    },
    show(built, key, view) {
      stage.clear();
      shown = built;
      holder.add(built.root);
      if (framed !== key) stage.frame(view);
      framed = key;
    },
    clear() {
      aura?.dispose();
      aura = null;
      shown?.dispose();
      shown = null;
      holder.clear();
      holder.rotation.set(0, 0, 0);
      accent.intensity = 0;
    },
    frame(view) {
      if (shown) frameCamera(camera, controls, shown.root, view);
    },
    setAura(trait, quality) {
      aura?.dispose();
      aura = null;
      const rig = shown?.rig;
      if (!rig) return;
      rig.setTint?.(trait && ELITE_TINT[trait], trait ? 0.22 : 0);
      if (!trait) return;
      aura = createEliteAura(trait, quality, 0.34);
      aura.setStrength(0.8);
      rig.root.add(aura.root);
    },
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      stage.clear();
      pedestalOwned.forEach((o) => o.dispose());
      pedestal.clear();
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
  return stage;
}
