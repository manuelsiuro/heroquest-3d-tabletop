// The stage the 3D preview pages share (props, set pieces, fx): renderer, board slab, walls,
// lights and the small controls, so a change to the board or the lighting reaches every page.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { floorMaterial, wallMaterial } from '../src/render/materials';
import { createPost, QUALITIES } from '../src/render/post';
import { type LightAnchor, type Quality, WALL_HEIGHT, WALL_THICKNESS } from '../src/render/types';
import { BOARD_RENDER_ORDER } from '../src/render/models/kit';
import { query, readout, type Section } from './kit/page';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
}

/** Renderer, scene, camera and orbit controls of the props and set-piece pages. */
export function createStage(fov: number): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0908');
  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  return { renderer, scene, camera, controls };
}

/** The game's post pipeline, kept to the window's size. */
export function stagePost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality) {
  const post = createPost(renderer, scene, camera, quality);
  post.setSize(innerWidth, innerHeight);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    post.setSize(innerWidth, innerHeight);
  });
  return post;
}

/** Board: an opaque w × d slab whose top is y = 0, drawn first (holes are punched after it). */
export function addBoardSlab(scene: THREE.Scene, w: number, d: number) {
  const boardGeo = new THREE.BoxGeometry(w, 0.3, d);
  boardGeo.translate(0, -0.15, 0);
  const uv = boardGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  const board = new THREE.Mesh(boardGeo, floorMaterial('hall'));
  board.receiveShadow = true;
  board.renderOrder = BOARD_RENDER_ORDER;
  scene.add(board);
}

/** A stretch of wall from x0 to x1 along z. */
export function addWallSegment(scene: THREE.Scene, x0: number, x1: number, z: number) {
  const g = new THREE.BoxGeometry(x1 - x0, WALL_HEIGHT, WALL_THICKNESS);
  const u = g.attributes.uv as THREE.BufferAttribute;
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < u.count; i++) u.setXY(i, (p.getX(i) + (x0 + x1) / 2) * 0.5, (p.getY(i) + WALL_HEIGHT / 2) * 0.5);
  const m = new THREE.Mesh(g, wallMaterial());
  m.position.set((x0 + x1) / 2, WALL_HEIGHT / 2, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}

/** A dim sky fill and a shadow-casting key light. */
export function addPreviewLights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight('#8a7a90', '#2a1a10', 0.35));
  const key = new THREE.DirectionalLight('#ffd2a0', 0.6);
  key.position.set(4, 10, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  // (as in the game's own light, scene/world.ts)
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8 });
  scene.add(key);
}

/** A point light standing in for a prop's light anchor (the game lights them the same way). */
export function syncLight(pl: THREE.PointLight, anchor: LightAnchor, root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  pl.position.copy(anchor.position).applyMatrix4(root.matrixWorld);
  pl.intensity = anchor.intensity * 3;
  pl.color.setHex(anchor.color);
}

/** The low / medium / high picker; the choice is kept in the URL (`?q=`). */
export function qualitySelect(section: Section, current: Quality, onChange: (q: Quality) => void) {
  return section.select('Quality', QUALITIES, current, (q) => {
    query.set('q', q);
    onChange(q);
  });
}

/** The quality a page opens at: `?q=`, or `fallback`. */
export const startQuality = (fallback: Quality): Quality => {
  const q = query.get('q') as Quality | null;
  return q && QUALITIES.includes(q) ? q : fallback;
};

/** Console handle: puts the camera at a point, looking at another. */
export const cameraAt =
  ({ camera, controls }: Stage) =>
  (x: number, y: number, z: number, tx = 0, ty = 0.3, tz = 0) => {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  };

/** What the last frame cost, for a readout. The renderer must not reset its counts by itself (`autoReset`). */
export const drawStats = ({ info }: THREE.WebGLRenderer) => `${info.render.calls} draw calls · ${info.render.triangles} triangles`;

/** The page's frame loop: `tick` moves the pieces on and returns the seconds the picture advances (0: frozen). */
export function runStage({ renderer, controls }: Stage, post: ReturnType<typeof createPost>, tick: (dt: number, time: number) => number, describe: () => string) {
  const info = readout();
  let frames = 0;
  // count the whole frame (every post pass), not only the last one
  renderer.info.autoReset = false;
  const clock = new THREE.Timer();
  const frame = () => {
    clock.update();
    const shown = tick(Math.min(clock.getDelta(), 0.05), clock.getElapsed());
    controls.update();
    renderer.info.reset();
    post.render(shown);
    if (frames++ % 30 === 0) info(`${describe()} · ${drawStats(renderer)}`);
    requestAnimationFrame(frame);
  };
  frame();
}
