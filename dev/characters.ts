// Dev preview for the character rigs: `npx vite --port 5301` → /dev/characters.html
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { floorMaterial } from '../src/render/materials';
import { createCompanionRig, createHeroRig, createMonsterRig, loadFigures } from '../src/render/models';
import { FIGURE_IDS } from '../src/render/models/figureList';
import type { Quality, Rig, RigAnim } from '../src/render/types';
import type { HeroClass, MonsterType } from '../src/engine/types';

const params = new URLSearchParams(location.search);
const quality = (params.get('q') as Quality) ?? 'high';
const only = params.get('only');
const reducedMotion = params.get('rm') === '1';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d0b0a');
scene.fog = new THREE.Fog('#0d0b0a', 14, 30);
if (params.get('env') !== '0') {
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
}
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 9, 11);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.4, 0);

scene.add(new THREE.HemisphereLight('#8a7a9a', '#2a1c14', 0.55));
const key = new THREE.DirectionalLight('#ffd8a8', 1.6);
key.position.set(4, 10, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -9;
key.shadow.camera.right = 9;
key.shadow.camera.top = 9;
key.shadow.camera.bottom = -9;
key.shadow.bias = -0.0005;
scene.add(key);
for (const [x, z, c] of [[-4, 2, '#ff9a4a'], [4, -2, '#ffb36a'], [0, 4, '#ff8a3a']] as const) {
  const l = new THREE.PointLight(c, 6, 9, 1.6);
  l.position.set(x, 1.8, z);
  scene.add(l);
}
const fm = floorMaterial('crypt');
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), fm);
fm.map!.repeat.set(20, 12);
fm.normalMap!.repeat.set(20, 12);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.85));
composer.addPass(new OutputPass());

await loadFigures(FIGURE_IDS);
type Entry = { name: string; make: () => Rig };
const heroes: HeroClass[] = ['sellsword', 'runesmith', 'ranger', 'arcanist'];
const monsters: MonsterType[] = ['goblin', 'orc', 'skeleton', 'ghoul', 'hound', 'cultist', 'revenant', 'sentinel', 'hollow_king'];
let seed = 1;
const entries: Entry[] = [
  ...heroes.map((h) => ({ name: h, make: () => createHeroRig(h, { seed: seed++, quality, reducedMotion }) })),
  { name: 'odo', make: () => createCompanionRig({ seed: seed++, quality, reducedMotion }) },
  ...monsters.map((m) => ({ name: m, make: () => createMonsterRig(m, { seed: seed++, quality, reducedMotion }) })),
  { name: 'hollow_king (boss)', make: () => createMonsterRig('hollow_king', { seed: seed++, quality, boss: true, reducedMotion }) },
  { name: 'orc (boss)', make: () => createMonsterRig('orc', { seed: seed++, quality, boss: true, reducedMotion }) },
];
const list = only ? entries.filter((e) => only.split(',').includes(e.name.split(' ')[0])) : entries;
const rigs: Rig[] = [];
const cols = Math.min(list.length, 8);
list.forEach((e, i) => {
  const rig = e.make();
  const row = Math.floor(i / cols);
  const col = i % cols;
  const n = Math.min(cols, list.length - row * cols);
  rig.root.position.set((col - (n - 1) / 2) * 1.1, 0, (row - 0.5) * 1.5 * (list.length > cols ? 1 : 0));
  scene.add(rig.root);
  rigs.push(rig);
});
(window as unknown as Record<string, unknown>).__rigs = rigs;
(window as unknown as Record<string, unknown>).__camera = camera;
(window as unknown as Record<string, unknown>).__controls = controls;

const ui = document.getElementById('ui')!;
const btn = (label: string, fn: () => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = fn;
  ui.appendChild(b);
};
for (const a of ['attack', 'shoot', 'cast', 'hit', 'death', 'cheer'] as RigAnim[]) btn(a, () => rigs.forEach((r) => r.play(a)));
let walking = false;
btn('walk', () => {
  walking = !walking;
  rigs.forEach((r) => r.setMoving(walking));
});
for (const m of [0, 1, 2] as const) btn('hl ' + m, () => rigs.forEach((r) => r.setHighlight(m)));
let turning = params.get('turn') === '1';
btn('turn', () => (turning = !turning));
// one figure alone, close up: ?only=<id>
const pick = document.createElement('select');
for (const name of ['all', ...new Set(entries.map((e) => e.name.split(' ')[0]))]) pick.add(new Option(name, name, false, name === (only ?? 'all')));
pick.onchange = () => {
  const q = new URLSearchParams(location.search);
  if (pick.value === 'all') q.delete('only');
  else q.set('only', pick.value);
  location.search = q.toString();
};
ui.appendChild(pick);
if (list.length <= 2) {
  camera.position.set(0, 1.5, 3.4);
  controls.target.set(0, 0.42, 0);
}
btn('reload', () => location.reload());

let paused = false;
let simT = 0;
/** Play `anim` on every rig and freeze at `t` seconds into it (for screenshots). */
(window as unknown as Record<string, unknown>).__scrub = (anim: RigAnim | null, t: number, moving = false) => {
  paused = true;
  rigs.forEach((r) => {
    r.setMoving(moving);
    if (anim) r.play(anim);
  });
  for (let k = 0; k < t / 0.02; k++) {
    simT += 0.02;
    rigs.forEach((r) => r.update(0.02, simT));
  }
};
(window as unknown as Record<string, unknown>).__resume = () => (paused = false);
const info = document.getElementById('info')!;
const clock = new THREE.Timer();
let frames = 0;
function loop() {
  clock.update();
  const dt = clock.getDelta();
  const t = clock.getElapsed();
  if (!paused) {
    simT = t;
    rigs.forEach((r) => r.update(dt, t));
    if (turning) rigs.forEach((r) => (r.root.rotation.y += dt * 0.8));
  }
  controls.update();
  composer.render();
  if (frames++ % 30 === 0) info.textContent = `quality ${quality} · ${rigs.length} rigs · calls ${renderer.info.render.calls} · tris ${renderer.info.render.triangles}`;
  requestAnimationFrame(loop);
}
renderer.info.autoReset = true;
loop();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
