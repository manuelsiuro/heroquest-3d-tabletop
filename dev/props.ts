// Dev preview for props, furniture and decor: `npx vite --port 5302 --strictPort`, open /dev/props.html.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { FurnitureType } from '../src/engine/types';
import { floorMaterial, wallMaterial } from '../src/render/materials';
import { createPost } from '../src/render/post';
import { createDecor, DECOR_FLOOR, DECOR_WALL, WALL_DECOR_MOUNT_Y, setDecorQuality } from '../src/render/models/decor';
import {
  BOARD_RENDER_ORDER,
  createAltar,
  createChest,
  createDoor,
  createFurniture,
  createStairs,
  createTorch,
  createTrap,
} from '../src/render/models/props';
import type { LightAnchor, Prop, Quality } from '../src/render/types';
import { WALL_HEIGHT, WALL_THICKNESS } from '../src/render/types';

const params = new URLSearchParams(location.search);
let quality: Quality = (params.get('q') as Quality) || 'high';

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
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 9, 11);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.3, 0);
controls.update();

// Board: an opaque slab whose top is y = 0 (renderOrder 0, before the hole punches).
const BW = 18;
const BD = 12;
const boardGeo = new THREE.BoxGeometry(BW, 0.3, BD);
boardGeo.translate(0, -0.15, 0);
const uv = boardGeo.attributes.uv as THREE.BufferAttribute;
for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * BW, uv.getY(i) * BD);
const board = new THREE.Mesh(boardGeo, floorMaterial('hall'));
board.receiveShadow = true;
board.renderOrder = BOARD_RENDER_ORDER;
scene.add(board);

// Back wall at z = -4.5 with two door gaps (x = -6 and x = -4).
const WZ = -4.5;
function wallSeg(x0: number, x1: number) {
  const g = new THREE.BoxGeometry(x1 - x0, WALL_HEIGHT, WALL_THICKNESS);
  const u = g.attributes.uv as THREE.BufferAttribute;
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < u.count; i++) u.setXY(i, (p.getX(i) + (x0 + x1) / 2) * 0.5, (p.getY(i) + WALL_HEIGHT / 2) * 0.5);
  const m = new THREE.Mesh(g, wallMaterial());
  m.position.set((x0 + x1) / 2, WALL_HEIGHT / 2, WZ);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
wallSeg(-9, -6.5);
wallSeg(-5.5, -4.5);
wallSeg(-3.5, 9);

scene.add(new THREE.HemisphereLight('#8a7a90', '#2a1a10', 0.35));
const key = new THREE.DirectionalLight('#ffd2a0', 0.6);
key.position.set(4, 10, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8 });
scene.add(key);

const post = createPost(renderer, scene, camera, quality);
post.setSize(innerWidth, innerHeight);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  post.setSize(innerWidth, innerHeight);
});

interface Placed {
  prop: Prop;
  light?: { anchor: LightAnchor; pl: THREE.PointLight };
}
let placed: Placed[] = [];
const doors: Array<ReturnType<typeof createDoor>> = [];
const chests: Array<ReturnType<typeof createChest>> = [];
let altar: ReturnType<typeof createAltar> | null = null;

function place(prop: Prop, x: number, z: number, ry = 0, y = 0) {
  prop.root.position.set(x, y, z);
  prop.root.rotation.y = ry;
  scene.add(prop.root);
  const p: Placed = { prop };
  const anchor = (prop as Partial<{ light: LightAnchor }>).light;
  if (anchor) {
    const pl = new THREE.PointLight(anchor.color, anchor.intensity * 3, 4.5, 2);
    prop.root.updateMatrixWorld(true);
    pl.position.copy(anchor.position).applyMatrix4(prop.root.matrixWorld);
    scene.add(pl);
    p.light = { anchor, pl };
  }
  placed.push(p);
  return prop;
}

function build() {
  for (const p of placed) {
    p.prop.dispose();
    p.light?.pl.removeFromParent();
  }
  placed = [];
  doors.length = 0;
  chests.length = 0;
  setDecorQuality(quality);
  const q = quality;
  // wall row
  doors.push(place(createDoor(false, q), -6, WZ) as ReturnType<typeof createDoor>);
  doors.push(place(createDoor(true, q), -4, WZ) as ReturnType<typeof createDoor>);
  const face = WZ + WALL_THICKNESS / 2;
  for (const x of [-7.5, -2.5, 3.5, 7.5]) place(createTorch(), x, face, 0, 0.72);
  place(createFurniture('bookcase', 3, 1, 1, q), -1.0, WZ + 0.5);
  place(createFurniture('bookcase', 2, 1, 2, q), 1.5, WZ + 0.5);
  let dx = 5;
  for (const k of DECOR_WALL) {
    place(createDecor(k, 3), dx, face, 0, WALL_DECOR_MOUNT_Y[k] ?? 0);
    dx += 0.9;
  }
  // furniture row
  const row1: Array<[FurnitureType, number, number, number]> = [
    ['table', 3, 2, -7],
    ['altar', 2, 1, -4.2],
    ['sarcophagus', 1, 2, -2.4],
    ['throne', 1, 1, -1],
    ['weapon_rack', 2, 1, 0.8],
    ['alchemy_bench', 2, 1, 3.2],
    ['well', 1, 1, 5.2],
    ['cage', 1, 1, 7],
  ];
  for (const [t, w, h, x] of row1) place(createFurniture(t, w, h, 5, q), x, -2.4);
  // second row
  place(createFurniture('brazier', 1, 1, 2, q), -7.5, 0.2);
  place(createFurniture('pillar', 1, 1, 3, q), -6, 0.2);
  place(createFurniture('pillar', 1, 1, 4, q), -5, 0.2);
  place(createFurniture('rubble', 2, 2, 6, q), -3.3, 0.2);
  chests.push(place(createChest(false, q), -1.4, 0.2, 0.3) as ReturnType<typeof createChest>);
  chests.push(place(createChest(true, q), -0.4, 0.2, -0.3) as ReturnType<typeof createChest>);
  altar = place(createAltar(), 1.2, 0.2) as ReturnType<typeof createAltar>;
  place(createStairs(), 3, 0.5);
  place(createTrap('pit'), 4.5, 0.5);
  place(createTrap('spear'), 6, 0.5);
  place(createTrap('glyph'), 7.5, 0.5);
  place(createFurniture('table', 2, 1, 9, q), 4.5, 2.2);
  // decor row
  let x = -7.5;
  for (const k of DECOR_FLOOR) {
    place(createDecor(k, 11), x, 2.6);
    place(createDecor(k, 29), x, 3.9);
    x += 1.2;
  }
}
build();

const ui = document.getElementById('ui')!;
function btn(label: string, run: () => void) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = run;
  ui.appendChild(b);
}
let open = false;
btn('doors/chests open', () => {
  open = !open;
  doors.forEach((d) => d.setOpen(open));
  chests.forEach((c) => c.setOpen(open));
});
let sealed = false;
btn('seal altar', () => {
  sealed = !sealed;
  altar?.setSealed(sealed);
});
const sel = document.createElement('select');
for (const v of ['low', 'medium', 'high']) sel.add(new Option(v, v, false, v === quality));
sel.onchange = () => {
  quality = sel.value as Quality;
  post.setQuality(quality);
  build();
};
ui.appendChild(sel);

(window as unknown as Record<string, unknown>).propsDebug = {
  view(x: number, y: number, z: number, tx = 0, ty = 0.3, tz = 0) {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  },
  setOpen(v: boolean) {
    doors.forEach((d) => d.setOpen(v));
    chests.forEach((c) => c.setOpen(v));
  },
  seal(v: boolean) {
    altar?.setSealed(v);
  },
  stats: () => renderer.info.render,
  scene,
};

const clock = new THREE.Timer();
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsed();
  for (const p of placed) {
    p.prop.update?.(dt, t);
    if (p.light) {
      p.light.pl.intensity = p.light.anchor.intensity * 3;
      p.light.pl.color.setHex(p.light.anchor.color);
    }
  }
  controls.update();
  post.render(dt);
  requestAnimationFrame(frame);
}
frame();
