// Dev preview for set pieces and terrain overlays: `npx vite --port 5302 --strictPort`, open /dev/setpieces.html.
// Debug handle: window.spDebug (view presets, focus on a piece, pause/advance time, trigger animations, draw stats).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { floorMaterial, wallMaterial } from '../src/render/materials';
import { createPost } from '../src/render/post';
import { BOARD_RENDER_ORDER, createTorch } from '../src/render/models/props';
import {
  createBarrel,
  createBonePile,
  createBridge,
  createChandelier,
  createEliteAura,
  createLever,
  createMineCart,
  createPortcullis,
  createRails,
  createRitualCircle,
  createShrine,
  createStatue,
  createVentMark,
  setSetpiecesReducedMotion,
  type EliteTrait,
  type SetPiece,
  type Tile,
} from '../src/render/models/setpieces';
import { createTerrainLayer, type TerrainKind } from '../src/render/models/terrainTiles';
import type { LightAnchor, Quality } from '../src/render/types';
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
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);

// Board: an opaque slab whose top is y = 0, drawn first (holes are punched after it).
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

/** Grid frame: tile [x, y] centre in world space. */
const G0 = new THREE.Vector3(-BW / 2 + 0.5, 0, -BD / 2 + 0.5);
const at = (x: number, y: number) => new THREE.Vector3(G0.x + x, 0, G0.z + y);

// Back wall along the board's top edge with a gap for the portcullis (grid x = 12).
const WZ = -BD / 2;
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
const gapX = at(12, 0).x;
wallSeg(-BW / 2, gapX - 0.5);
wallSeg(gapX + 0.5, BW / 2);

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

// ---------------------------------------------------------------- the pieces

interface Placed {
  name: string;
  piece: SetPiece;
  pl?: THREE.PointLight;
}
let placed: Placed[] = [];

function place<T extends SetPiece>(name: string, piece: T, pos: THREE.Vector3, ry = 0, y = 0): T {
  piece.root.position.set(pos.x, y, pos.z);
  piece.root.rotation.y = ry;
  scene.add(piece.root);
  const p: Placed = { name, piece };
  if (piece.light) {
    p.pl = new THREE.PointLight(piece.light.color, 0, 4.5, 2);
    scene.add(p.pl);
  }
  placed.push(p);
  return piece;
}

const TERRAIN: Record<TerrainKind, Tile[]> = {
  water: [
    [0, 1],
    [1, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 2],
    [1, 3],
    [2, 3],
  ],
  chasm: [
    [5, 1],
    [6, 1],
    [5, 2],
    [6, 2],
    [7, 2],
    [6, 3],
  ],
  rubble: [
    [0, 5],
    [1, 5],
    [0, 6],
    [1, 6],
    [2, 6],
  ],
  embers: [
    [4, 5],
    [5, 5],
    [6, 5],
    [4, 6],
    [5, 6],
  ],
  dark: [
    [0, 8],
    [1, 8],
    [2, 8],
    [0, 9],
    [1, 9],
    [2, 9],
    [1, 10],
  ],
};
const RAILS: Tile[] = [
  [4, 9],
  [5, 9],
  [6, 9],
  [7, 9],
  [8, 9],
  [8, 10],
  [8, 11],
];

/** A stand-in figure: a painted base and a capsule body (auras and darkness test). */
function dummyFigure(color: string): THREE.Group {
  const g = new THREE.Group();
  const baseM = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.05, 24), new THREE.MeshStandardMaterial({ color: '#2a241e', roughness: 0.7 }));
  baseM.position.y = 0.025;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.32, 4, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  body.position.y = 0.36;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshStandardMaterial({ color: '#c8a888', roughness: 0.6 }));
  head.position.y = 0.66;
  for (const m of [baseM, body, head]) {
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

const P: Record<string, SetPiece> = {};
const figures: THREE.Object3D[] = [];
const traits: EliteTrait[] = ['burning', 'armoured', 'swift', 'vampiric'];

function build() {
  for (const p of placed) {
    p.piece.dispose();
    p.pl?.removeFromParent();
  }
  placed = [];
  figures.forEach((f) => f.removeFromParent());
  figures.length = 0;
  const q = quality;
  const torchZ = WZ + WALL_THICKNESS / 2;
  for (const x of [-7.5, -2.5, 1.5, 6.5]) place('torch', createTorch() as unknown as SetPiece, new THREE.Vector3(x, 0, torchZ), 0, 0.72);
  for (const kind of Object.keys(TERRAIN) as TerrainKind[]) P[kind] = place(kind, createTerrainLayer(kind, TERRAIN[kind], q), G0);
  P.rails = place('rails', createRails(RAILS, q), G0);
  P.bridge = place(
    'bridge',
    createBridge(
      [
        [5, 2],
        [6, 2],
        [7, 2],
      ],
      q,
    ),
    G0,
  );
  P.cart = place('cart', createMineCart(q), at(4, 9));
  P.shrine = place('shrine', createShrine(q), at(10, 2));
  P.vent = place('vent', createVentMark(q), at(12, 2));
  P.barrel = place('barrel', createBarrel(q), at(14, 2), 0.4);
  P.chandelier = place('chandelier', createChandelier(q), at(16, 2));
  P.lever = place('lever', createLever(q), at(10, 5));
  P.statue = place('statue', createStatue(q), at(12, 5));
  P.bones = place('bones', createBonePile(q), at(14, 5));
  P.ritual = place('ritual', createRitualCircle(q), at(16, 5));
  P.portcullis = place('portcullis', createPortcullis(q), new THREE.Vector3(gapX, 0, WZ));
  // figures: one standing in the darkness, four wearing the elite auras
  const inDark = dummyFigure('#5a7a9a');
  inDark.position.copy(at(1, 9));
  scene.add(inDark);
  figures.push(inDark);
  traits.forEach((t, i) => {
    const f = dummyFigure(['#8a3a2a', '#6a7a8a', '#3a7a6a', '#5a2a3a'][i]);
    f.position.copy(at(10 + i * 2, 8));
    scene.add(f);
    figures.push(f);
    const aura = createEliteAura(t, q);
    aura.root.position.y = 0.05;
    f.add(aura.root);
    const p: Placed = { name: `aura:${t}`, piece: aura };
    if (aura.light) {
      p.pl = new THREE.PointLight(aura.light.color, 0, 4.5, 2);
      scene.add(p.pl);
    }
    placed.push(p);
    P[`aura:${t}`] = aura;
  });
}
build();

// ---------------------------------------------------------------- UI

const ui = document.getElementById('ui')!;
function btn(label: string, run: () => void) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = run;
  ui.appendChild(b);
}
type Any = Record<string, (...a: unknown[]) => unknown>;
const call = (name: string, fn: string, ...args: unknown[]) => (P[name] as unknown as Any)[fn](...args);

const sel = document.createElement('select');
sel.id = 'quality';
for (const v of ['low', 'medium', 'high']) sel.add(new Option(v, v, false, v === quality));
sel.onchange = () => {
  quality = sel.value as Quality;
  post.setQuality(quality);
  build();
};
ui.appendChild(sel);
const rm = document.createElement('label');
const rmBox = document.createElement('input');
rmBox.id = 'reduced-motion';
rmBox.type = 'checkbox';
rmBox.onchange = () => setSetpiecesReducedMotion(rmBox.checked);
rm.append(rmBox, 'reduced motion');
ui.appendChild(rm);
btn('reset all', () => build());
btn('shrine: pray', () => call('shrine', 'pray'));
btn('cart: run', () =>
  call('cart', 'run', [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [4, 1],
    [4, 2],
  ]),
);
btn('cart: reset', () => call('cart', 'reset'));
btn('vent: erupt', () => call('vent', 'erupt'));
let lit = false;
btn('barrel: fuse', () => call('barrel', 'setLit', (lit = !lit)));
btn('barrel: explode', () => call('barrel', 'explode'));
btn('barrel: reset', () => call('barrel', 'reset'));
btn('chandelier: fall', () => call('chandelier', 'fall'));
btn('chandelier: reset', () => call('chandelier', 'reset'));
btn('lever: pull', () => call('lever', 'pull', !(P.lever as unknown as { on: boolean }).on));
btn('portcullis: raise', () => call('portcullis', 'raise'));
btn('portcullis: lower', () => call('portcullis', 'lower'));
let dir = 1;
btn('statue: slide', () => {
  call('statue', 'slide', dir, 0);
  dir = -dir;
});
btn('bridge: cut', () => call('bridge', 'cut'));
btn('bridge: reset', () => call('bridge', 'reset'));
btn('bones: reassemble', () => call('bones', 'reassemble'));
btn('bones: reset', () => call('bones', 'reset'));
const ritual = document.createElement('label');
const slider = document.createElement('input');
slider.id = 'ritual-progress';
slider.type = 'range';
slider.min = '0';
slider.max = '1';
slider.step = '0.01';
slider.value = '0';
slider.oninput = () => call('ritual', 'progress', Number(slider.value));
ritual.append('ritual', slider);
ui.appendChild(ritual);
btn('ritual: break', () => call('ritual', 'break'));
btn('ritual: reset', () => call('ritual', 'reset'));

// ---------------------------------------------------------------- camera & debug

/** Board camera: polar angle from vertical, distance, azimuth (the game's presets). */
function orbit(target: THREE.Vector3, polar: number, dist: number, az = 0) {
  controls.target.copy(target);
  camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(dist, polar, az)));
  controls.update();
}
orbit(new THREE.Vector3(0, 0, 0.5), 0.72, 14.5);

// a warm work lamp that follows the orbit target (off by default; spDebug.lamp(true))
const lamp = new THREE.PointLight('#ffc890', 0, 5, 2);
scene.add(lamp);

let paused = false;
let simTime = 0;
function step(dt: number) {
  simTime += dt;
  for (const p of placed) {
    p.piece.update(dt, simTime);
    const a: LightAnchor | undefined = p.piece.light;
    if (a && p.pl) {
      p.piece.root.updateMatrixWorld(true);
      p.pl.position.copy(a.position).applyMatrix4(p.piece.root.matrixWorld);
      p.pl.intensity = a.intensity * 3;
      p.pl.color.setHex(a.color);
    }
  }
}

(window as unknown as Record<string, unknown>).spDebug = {
  view(x: number, y: number, z: number, tx = 0, ty = 0.3, tz = 0) {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  },
  /** Game-like camera on a piece: polar ~0.72 (table) .. 0.95; distance in units. */
  focus(name: string, dist = 4.5, polar = 0.78, az = 0) {
    const p = P[name];
    const t = p ? p.root.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    if (p && name in TERRAIN) {
      const tiles = TERRAIN[name as TerrainKind];
      const c = tiles.reduce((acc, [x, y]) => acc.add(at(x, y)), new THREE.Vector3()).divideScalar(tiles.length);
      t.copy(c);
    }
    if (name === 'bridge') t.copy(at(6, 2));
    if (name === 'rails') t.copy(at(6.5, 9.8));
    t.y = 0.3;
    orbit(t, polar, dist, az);
  },
  table() {
    orbit(new THREE.Vector3(0, 0, 0.5), 0.72, 14.5);
  },
  lamp(on: boolean, k = 30) {
    lamp.intensity = on ? k : 0;
  },
  pause(v: boolean) {
    paused = v;
  },
  /** Advance the simulation by `sec` in 1/60 steps (works while paused). */
  advance(sec: number) {
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) step(1 / 60);
  },
  call,
  rebuild: build,
  setQuality(q: Quality) {
    quality = q;
    sel.value = q;
    post.setQuality(q);
    build();
  },
  reduced(v: boolean) {
    rmBox.checked = v;
    setSetpiecesReducedMotion(v);
  },
  /** Draw calls and triangles of one piece rendered alone (from the current camera). */
  /** Static count of one piece: draw calls (visible meshes, points, sprites) and triangles, ignoring shadow passes. */
  measure(name: string) {
    const p = P[name];
    if (!p) return null;
    let calls = 0;
    let triangles = 0;
    let points = 0;
    p.root.traverseVisible((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!g || !(o as THREE.Mesh).material) return;
      calls++;
      if ((o as THREE.Points).isPoints) {
        points += g.drawRange.count === Infinity ? g.attributes.position.count : g.drawRange.count;
        return;
      }
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      triangles += n * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
    });
    return { calls, triangles: Math.round(triangles), points };
  },
  stats: () => ({ ...renderer.info.render }),
  scene,
  P,
};

const clock = new THREE.Timer();
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!paused) step(dt);
  controls.update();
  lamp.position.copy(controls.target).add(new THREE.Vector3(0.6, 1.4, 0.9));
  post.render(paused ? 0 : dt);
  requestAnimationFrame(frame);
}
frame();
