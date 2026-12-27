// Dev preview for set pieces and terrain overlays (dashboard: /dev/#/setpieces).
// Debug handle: window.spDebug (view presets, focus on a piece, pause/advance time, trigger animations, draw stats).
import { panel, readout, query } from './kit/page';
import * as THREE from 'three';
import { ELITE_TRAITS } from '../src/engine/types';
import { createTorch } from '../src/render/models/props';
import { createBarrel } from '../src/render/models/barrel';
import { createBonePile } from '../src/render/models/bonePile';
import { createBridge } from '../src/render/models/bridge';
import { createChandelier } from '../src/render/models/chandelier';
import { createLever } from '../src/render/models/lever';
import { createRitualCircle } from '../src/render/models/ritualCircle';
import { createStatue } from '../src/render/models/statue';
import { createPortcullis, createShrine } from '../src/render/models/furnishPieces';
import { createMineCart, createRails, createVentMark } from '../src/render/models/terrainPieces';
import { createEliteAura } from '../src/render/models/eliteAura';
import { setModelsReducedMotion } from '../src/render/models';
import { createTerrainLayer, type TerrainKind } from '../src/render/models/terrainTiles';
import type { Quality } from '../src/render/types';
import { WALL_THICKNESS } from '../src/render/types';
import { addBoardSlab, addPreviewLights, addWallSegment, createStage, qualitySelect, stagePost, startQuality, syncLight } from './stage';
import { type SetPiece, type Tile } from '../src/render/models/pieceKit';
import { createKey, createRunestone, createSconce, createSecretSign, createWorkedDoor } from '../src/render/models/doorworks';
import { KEY_COLORS, type DoorState } from '../src/engine/types';

let quality = startQuality('high');

const { renderer, scene, camera, controls } = createStage(42);

const BW = 18;
const BD = 12;
addBoardSlab(scene, BW, BD);

/** Grid frame: tile [x, y] centre in world space. */
const G0 = new THREE.Vector3(-BW / 2 + 0.5, 0, -BD / 2 + 0.5);
const at = (x: number, y: number) => new THREE.Vector3(G0.x + x, 0, G0.z + y);

// Back wall along the board's top edge with a gap for the portcullis (grid x = 12).
const WZ = -BD / 2;
const gapX = at(12, 0).x;
addWallSegment(scene, -BW / 2, gapX - 0.5, WZ);
addWallSegment(scene, gapX + 0.5, BW / 2, WZ);
addPreviewLights(scene);
const post = stagePost(renderer, scene, camera, quality);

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
  // the Deep Vaults' doors and secrets: four doors in the free band between the prop rows and
  // the elite figures (in the default view, clear of the readout), keys and a rune stone between
  // the two rows behind them, a sconce and the two signs of a secret door on the back wall
  const door = (spec: Parameters<typeof createWorkedDoor>[0]) => createWorkedDoor(spec, q) as unknown as SetPiece;
  P.locked = place('locked', door({ lock: 'brass', secret: false }), at(10, 6.5));
  P.stuck = place('stuck', door({ stuck: true, secret: false }), at(12, 6.5));
  P.rune = place('rune', door({ rune: true, secret: false }), at(14, 6.5));
  P.illusory = place('illusory', door({ illusory: true, secret: true }), at(16, 6.5));
  KEY_COLORS.forEach((k, i) => (P[`key:${k}`] = place(`key:${k}`, createKey(k, q), at(10 + i, 3.6))));
  P.runestone = place('runestone', createRunestone(q), at(15, 3.6));
  P.sconce = place('sconce', createSconce(q), at(3, 0));
  P.cracks = place('cracks', createSecretSign('cracks', q), new THREE.Vector3(at(4, 0).x, 0, WZ));
  P.draught = place('draught', createSecretSign('draught', q), new THREE.Vector3(at(8, 0).x, 0, WZ));
  // figures: one standing in the darkness, four wearing the elite auras
  const inDark = dummyFigure('#5a7a9a');
  inDark.position.copy(at(1, 9));
  scene.add(inDark);
  figures.push(inDark);
  ELITE_TRAITS.forEach((t, i) => {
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

const ui = panel('Set pieces');
type Any = Record<string, (...a: unknown[]) => unknown>;
const call = (name: string, fn: string, ...args: unknown[]) => (P[name] as unknown as Any)[fn](...args);

const render = ui.section('Render');
const sel = qualitySelect(render, quality, (q) => {
  quality = q;
  post.setQuality(quality);
  build();
});
const rmBox = render.switch('Reduced motion', query.flag('rm'), (on) => {
  query.set('rm', on);
  setModelsReducedMotion(on);
});
setModelsReducedMotion(rmBox.checked);
render.button('Reset all', () => build());

const act = (piece: string, actions: Array<[string, () => void]>) => {
  const sec = ui.section(piece);
  for (const [label, run] of actions) sec.button(label, run);
  return sec;
};
act('Shrine', [['Pray', () => call('shrine', 'pray')]]);
act('Mine cart', [
  ['Run', () => call('cart', 'run', [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2]])],
  ['Reset', () => call('cart', 'reset')],
]);
act('Vent', [['Erupt', () => call('vent', 'erupt')]]);
act('Barrel', [
  ['Explode', () => call('barrel', 'explode')],
  ['Reset', () => call('barrel', 'reset')],
]).button('Fuse lit', (on) => call('barrel', 'setLit', on), { toggle: true });
act('Chandelier', [
  ['Fall', () => call('chandelier', 'fall')],
  ['Reset', () => call('chandelier', 'reset')],
]);
act('Lever', [['Pull', () => call('lever', 'pull', !(P.lever as unknown as { on: boolean }).on)]]);
act('Portcullis', [
  ['Raise', () => call('portcullis', 'raise')],
  ['Lower', () => call('portcullis', 'lower')],
]);
let dir = 1;
act('Statue', [
  [
    'Slide',
    () => {
      call('statue', 'slide', dir, 0);
      dir = -dir;
    },
  ],
]);
act('Bridge', [
  ['Cut', () => call('bridge', 'cut')],
  ['Reset', () => call('bridge', 'reset')],
]);
act('Bones', [
  ['Reassemble', () => call('bones', 'reassemble')],
  ['Reset', () => call('bones', 'reset')],
]);
const ritual = act('Ritual circle', [
  ['Break', () => call('ritual', 'break')],
  [
    'Reset',
    () => {
      slider.value = '0';
      call('ritual', 'reset');
    },
  ],
]);
const doorState = (o: Partial<DoorState>) => ({ open: false, found: false, ...o }) as DoorState;
act('Locked door', [
  ['Unlock', () => call('locked', 'unlock')],
  ['Open', () => call('locked', 'setOpen', true)],
  ['Bash', () => call('locked', 'bash')],
  ['Break', () => call('locked', 'smash')],
]);
act('Stuck door', [
  ['Bash', () => call('stuck', 'bash')],
  ['Break', () => call('stuck', 'smash')],
]);
act('Rune seal', [
  ['Paired colour', () => (call('rune', 'sync', doorState({}), '#c88cff'), call('runestone', 'setColor', '#c88cff'))],
  ['Unseal', () => call('rune', 'unseal')],
]);
act('Illusory wall', [['Found', () => call('illusory', 'sync', doorState({ open: true, found: true }))]]);
act('Rune stone', [['Touch', () => call('runestone', 'work')]]);
act('Sconce', [
  ['Found', () => call('sconce', 'setColor', 'found')],
  ['Pull', () => call('sconce', 'work')],
]);
const slider = ritual.slider('Progress', { min: 0, max: 1, step: 0.01, value: 0 }, (v) => call('ritual', 'progress', v));
slider.id = 'ritual-progress';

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
    if (p.piece.light && p.pl) syncLight(p.pl, p.piece.light, p.piece.root);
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
    setModelsReducedMotion(v);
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

const info = readout();
let frames = 0;
// count the whole frame (every post pass), not only the last one
renderer.info.autoReset = false;
const clock = new THREE.Timer();
function frame() {
  clock.update();
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!paused) step(dt);
  controls.update();
  lamp.position.copy(controls.target).add(new THREE.Vector3(0.6, 1.4, 0.9));
  renderer.info.reset();
  post.render(paused ? 0 : dt);
  if (frames++ % 30 === 0) info(`quality ${quality} · ${placed.length} pieces · ${renderer.info.render.calls} draw calls · ${renderer.info.render.triangles} triangles`);
  requestAnimationFrame(frame);
}
frame();
