// Dev preview for the character rigs (dashboard: /dev/#/characters, or /dev/characters.html?only=goblin, or the villagers of a land: ?only=coast).
import { panel, query, readout } from './kit/page';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { floorMaterial } from '../src/render/materials';
import { createCaptiveRig, createCompanionRig, createHeroRig, createMonsterRig, createTraderRig, createFolkRig, loadFigures } from '../src/render/models';
import { TRADER_IDS } from '../src/content/traders';
import { FOLK_IDS } from '../src/content/world/folk';
import { REGION_LIST } from '../src/content/world/regions';
import { HERO_ORDER, MONSTER_TYPES } from '../src/engine/types';
import { CLIPS, FIGURE_IDS } from '../src/render/models/figureList';
import type { Rig, RigAnim } from '../src/render/types';
import { drawStats, qualitySelect, startQuality } from './stage';

const quality = startQuality('high');
const only = query.get('only');
const reducedMotion = query.flag('rm');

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
if (query.get('env') !== '0') {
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
let seed = 1;
const entries: Entry[] = [
  ...HERO_ORDER.map((h) => ({ name: h, make: () => createHeroRig(h, { seed: seed++, quality, reducedMotion }) })),
  { name: 'odo', make: () => createCompanionRig({ seed: seed++, quality, reducedMotion }) },
  // a Deep Vaults rescue's captive: a figure of its own (blender/figures/captive.py), an old prisoner in rags and broken shackles
  { name: 'captive', make: () => createCaptiveRig({ seed: seed++, quality, reducedMotion }) },
  { name: 'lad', make: () => createCompanionRig({ seed: seed++, quality, reducedMotion }, 'lad') },
  ...TRADER_IDS.map((id) => ({ name: id, make: () => createTraderRig(id, { seed: seed++, quality, reducedMotion }) })),
  ...FOLK_IDS.map((id) => ({ name: id, make: () => createFolkRig(id, { seed: seed++, quality, reducedMotion }) })),
  // the catalogue's creatures have their own page (dev/catalogue)
  ...MONSTER_TYPES.map((m) => ({ name: m, make: () => createMonsterRig(m, { seed: seed++, quality, reducedMotion }) })),
  { name: 'hollow_king (boss)', make: () => createMonsterRig('hollow_king', { seed: seed++, quality, boss: true, reducedMotion }) },
  { name: 'orc (boss)', make: () => createMonsterRig('orc', { seed: seed++, quality, boss: true, reducedMotion }) },
];
/** The villagers of each land, to look at together: `only=<land>`. */
const lands = REGION_LIST.map((r) => ({ id: r.id, folk: Object.keys(r.folkHome) }));
const names = lands.find((l) => l.id === only)?.folk ?? only?.split(',');
const list = names ? entries.filter((e) => names.includes(e.name.split(' ')[0])) : entries;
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

// the rigs are built at load: a change of figure, quality or motion reloads the page
const reload = (key: string, value: string | boolean | null) => {
  query.set(key, value);
  location.reload();
};
const ui = panel('Characters');
const figures = ui.section('Figures');
figures.select('Show', ['all', ...lands.map((l) => l.id), ...new Set(entries.map((e) => e.name.split(' ')[0]))], only ?? 'all', (v) => reload('only', v === 'all' ? null : v));
qualitySelect(figures, quality, (q) => reload('q', q));
figures.switch('Reduced motion', reducedMotion, (on) => reload('rm', on));
const anim = ui.section('Animation');
// the clips a rig plays once (idle and walk run on their own)
for (const a of CLIPS.filter((c): c is RigAnim => c !== 'idle' && c !== 'walk')) anim.button(a, () => rigs.forEach((r) => r.play(a)));
anim.button('Walk', (on) => rigs.forEach((r) => r.setMoving(on)), { toggle: true });
let turning = query.flag('turn');
anim.button('Turn', (on) => (turning = on), { toggle: true, on: turning });
const hl = ui.section('Highlight');
for (const [m, label] of [[0, 'None'], [1, 'Selected hero'], [2, 'Valid target']] as const) hl.button(label, () => rigs.forEach((r) => r.setHighlight(m)));
if (list.length <= 2) {
  camera.position.set(0, 1.5, 3.4);
  controls.target.set(0, 0.42, 0);
}

let paused = false;
let simT = 0;
/** Play `anim` on every rig and freeze at `t` seconds into it (for screenshots). */
const scrub = (anim: RigAnim | null, t: number, moving = false) => {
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
Object.assign(window, { __rigs: rigs, __camera: camera, __controls: controls, __scrub: scrub, __resume: () => (paused = false) });
const info = readout();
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
  renderer.info.reset();
  composer.render();
  if (frames++ % 30 === 0) info(`quality ${quality} · ${rigs.length} figures · ${drawStats(renderer)}`);
  requestAnimationFrame(loop);
}
// count the whole frame (every pass), not only the last one
renderer.info.autoReset = false;
loop();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
