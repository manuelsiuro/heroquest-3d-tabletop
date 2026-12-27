// The catalogue gallery (dashboard: /dev/#/catalogue, or /dev/catalogue.html?show=gravemane): every prompt of
// json/ as a card, the models made so far drawn by the game's own loader, and one model at a time on a stage.
import { panel, query, readout } from './kit/page';
import './catalogue.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOGUE, CATALOGUE_BUDGET, modelPath, type CatalogueEntry } from '../src/content/catalogue';
import type { FindId } from '../src/content/finds/finds';
import type { Grade } from '../src/content/finds/grades';
import { isRelic } from '../src/content/finds/legends';
import { setOf } from '../src/content/finds/sets';
import { en } from '../src/i18n/en';
import { freeModel, preloadFigures } from '../src/render/models/figureAssets';
import { createGltfRig } from '../src/render/models/gltfRig';
import { CLIPS } from '../src/render/models/figureList';
import type { Rig, RigAnim } from '../src/render/types';
import { ENTRY_OF, PROMPTS, type Prompt } from './catalogueSource';
import { kept } from './kit/browser';
import { h } from './kit/dom';
import { addBoardSlab, addPreviewLights, createStage, drawStats, qualitySelect, stagePost, startQuality } from './stage';

interface Row extends Prompt {
  entry: CatalogueEntry | null;
}
const byId = new Map(CATALOGUE.map((e) => [e.id, e]));
const rows: Row[] = PROMPTS.map((p) => ({ ...p, entry: byId.get(ENTRY_OF[p.id]) ?? null }));

// ---------------------------------------------------------------- your marks, kept in this browser

type Mark = { verdict?: 'good' | 'redo'; note?: string };
const MARKS = 'ashen-catalogue-marks';
const marks = kept<Mark>(MARKS);
function setMark(id: string, m: Mark) {
  marks[id] = { ...marks[id], ...m };
  if (!marks[id].verdict && !marks[id].note) delete marks[id];
  localStorage.setItem(MARKS, JSON.stringify(marks));
}
function marksText() {
  const line = (r: Row) => `${r.entry!.id} (${r.id})${marks[r.entry!.id].note ? `: ${marks[r.entry!.id].note}` : ''}`;
  const of = (v?: string) => rows.filter((r) => r.entry && marks[r.entry.id] && marks[r.entry.id].verdict === v).map(line);
  const part = (title: string, list: string[]) => (list.length ? `${title}:\n${list.map((l) => `- ${l}`).join('\n')}\n` : '');
  return part('Redo', of('redo')) + part('Good', of('good')) + part('Notes only', of(undefined)) || 'No marks yet.';
}

// ---------------------------------------------------------------- the stage

const quality = startQuality('high');
const { renderer, scene, camera, controls } = createStage(32);
const post = stagePost(renderer, scene, camera, quality);
addBoardSlab(scene, 6, 6);
addPreviewLights(scene);
// the game's room light, so metal has something to reflect
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = env;
scene.environmentIntensity = 0.4;
for (const [x, z, c, i] of [[-1.6, 1.4, '#ffb06a', 5], [1.8, 0.6, '#ffd2a0', 3], [0.4, -1.8, '#ff8a4a', 4]] as const) {
  const l = new THREE.PointLight(c, i, 7, 1.6);
  l.position.set(x, 1.7, z);
  scene.add(l);
}
controls.enableDamping = true;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const urlOf = (e: CatalogueEntry) => `/${modelPath(e)}.glb`;

/** A model ready to show: a creature's rig, or an item standing at its own size. */
interface Shown {
  root: THREE.Object3D;
  rig: Rig | null;
  height: number;
  dispose(): void;
}
async function make(e: CatalogueEntry): Promise<Shown> {
  if (e.kind === 'creature') {
    const id = modelPath(e);
    await preloadFigures([id]);
    const rig = createGltfRig(id, { seed: 1, quality, boss: !!e.boss, reducedMotion: false }, 'monster');
    return { root: rig.root, rig, height: rig.height, dispose: () => rig.dispose() };
  }
  const { scene: model } = await loader.loadAsync(urlOf(e));
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    if (quality === 'low') (m.material as THREE.MeshStandardMaterial).normalMap = null;
  });
  const root = new THREE.Group();
  root.add(model);
  const height = new THREE.Box3().setFromObject(model).max.y;
  return {
    root,
    rig: null,
    height,
    dispose() {
      root.removeFromParent();
      freeModel(model);
    },
  };
}

const HERO = 'sellsword';
let shown: Shown | null = null;
let current: CatalogueEntry | null = null;
let hero: Rig | null = null;
let turning = true;
let ticket = 0;
let sheet = h('aside', { class: 'cat-sheet', hidden: true });
document.body.append(sheet);

function frame() {
  if (!shown || !current) return;
  const box = new THREE.Box3().setFromObject(shown.root);
  const reach = Math.max(shown.height, current.kind === 'item' ? box.getSize(new THREE.Vector3()).length() * 0.8 : 0.95);
  const y = shown.height / 2;
  const d = (hero ? Math.max(reach, 1.1) * 1.5 : reach) * 2.35;
  controls.target.set(hero ? 0.35 : 0, y, 0);
  camera.position.set(controls.target.x + d * 0.35, y + d * 0.42, d * 0.88);
  camera.near = d / 60;
  camera.updateProjectionMatrix();
  controls.update();
}

async function showHero(on: boolean) {
  hero?.dispose();
  hero = null;
  if (on) {
    await preloadFigures([HERO]);
    hero = createGltfRig(HERO, { seed: 3, quality, reducedMotion: false }, 'hero');
    hero.root.position.set(0.95, 0, 0);
    scene.add(hero.root);
  }
  frame();
}

async function show(id: string) {
  const e = byId.get(id);
  if (!e) return;
  const mine = ++ticket;
  const next = await make(e);
  if (mine !== ticket) return next.dispose();
  shown?.dispose();
  shown = next;
  current = e;
  scene.add(next.root);
  wall.hidden = true;
  ui.el.hidden = false;
  sheet.hidden = false;
  clips.hidden = e.kind !== 'creature';
  frame();
  query.set('show', id);
  fillSheet(e, next);
}
function back() {
  ticket++;
  shown?.dispose();
  shown = current = null;
  sheet.hidden = ui.el.hidden = true;
  wall.hidden = false;
  query.set('show', null);
  draw();
}
/** The models made so far, in the order of the cards on the wall. */
const neighbours = () => filtered().filter((r) => r.entry).map((r) => r.entry!.id);
function step(d: number) {
  const list = neighbours();
  if (current && list.length) void show(list[(list.indexOf(current.id) + d + list.length) % list.length]);
}

function count(root: THREE.Object3D) {
  let tris = 0;
  let draws = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    draws++;
    tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  });
  return { tris, draws };
}

function fillSheet(e: CatalogueEntry, s: Shown) {
  const row = rows.find((r) => r.entry === e)!;
  const { tris, draws } = count(s.root);
  const budget = CATALOGUE_BUDGET[e.boss ? 'boss' : e.kind];
  const size = h('dd', null, '…');
  void fetch(urlOf(e))
    .then((r) => r.blob())
    .then((b) => (size.textContent = `${Math.round(b.size / 1024)} KB of ${budget.bytes / 1024}`));
  const good = h('button', { class: 'btn', type: 'button' }, 'Good');
  const redo = h('button', { class: 'btn', type: 'button' }, 'Redo');
  const paint = () => {
    good.classList.toggle('is-on', marks[e.id]?.verdict === 'good');
    redo.classList.toggle('is-on', marks[e.id]?.verdict === 'redo');
  };
  const press = (v: 'good' | 'redo') => () => {
    setMark(e.id, { verdict: marks[e.id]?.verdict === v ? undefined : v });
    paint();
  };
  good.onclick = press('good');
  redo.onclick = press('redo');
  paint();
  const note = h('textarea', { class: 'input', placeholder: 'What should change?', 'aria-label': 'Note' });
  note.value = marks[e.id]?.note ?? '';
  note.oninput = () => setMark(e.id, { note: note.value.trim() });
  // an item that is a relic, or a piece of a set
  const set = setOf(e.id as FindId);
  const marksOf = [isRelic(e.id) && `relic: ${en[`legend.${e.id}`]}`, set && `set: ${en[`set.${set}.name`]}`].filter(Boolean).join(' · ');
  const story = marksOf ? [h('dt', null, 'Story'), h('dd', null, marksOf)] : [];
  const fresh = h(
    'aside',
    { class: 'cat-sheet' },
    h('h2', null, e.name.en),
    h('p', null, e.name.fr),
    h('p', null, `Made from “${row.name}”: ${row.text}`),
    h('dl', null, h('dt', null, 'Id'), h('dd', { class: 'mono' }, e.id), h('dt', null, 'Family'), h('dd', null, `${e.family}, ${e.kind === 'item' ? `grade ${e.tier} (${en[`grade.${e.tier as Grade}`]})` : `tier ${e.tier}`}`), ...story, h('dt', null, 'Triangles'), h('dd', null, `${tris} of ${budget.tris}`), h('dt', null, 'Draw calls'), h('dd', null, String(draws)), h('dt', null, 'File'), size),
    h('div', { class: 'cat-marks' }, good, redo),
    note
  );
  sheet.replaceWith(fresh);
  sheet = fresh;
}

const ui = panel('Catalogue');
const nav = ui.section('Model');
nav.button('All models', back);
nav.button('Previous', () => step(-1), { title: 'Left arrow' });
nav.button('Next', () => step(1), { title: 'Right arrow' });
nav.button('Turn', (on) => (turning = on), { toggle: true, on: turning });
nav.button('Beside a hero', (on) => void showHero(on), { toggle: true });
// (the models are built at a quality: a change reloads the page)
qualitySelect(nav, quality, () => location.reload());
const anim = ui.section('Animation');
const clips = anim.el.parentElement!;
for (const a of CLIPS.filter((c): c is RigAnim => c !== 'idle' && c !== 'walk'))
  anim.button(a[0].toUpperCase() + a.slice(1), async () => {
    // a figure that died has burnt away: bring in a new one
    if (shown?.rig && !shown.rig.root.visible && current) await show(current.id);
    shown?.rig?.play(a);
  });
anim.button('Walk', (on) => shown?.rig?.setMoving(on), { toggle: true });
ui.el.hidden = true;
addEventListener('keydown', (e) => {
  if (!current || (e.target as HTMLElement).matches('input, textarea, select')) return;
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Escape') back();
});

// ---------------------------------------------------------------- the wall

const PAGE = 60;
const filter = { file: query.get('file') ?? '', category: '', family: '', state: query.get('state') ?? '', q: '' };
let page = 0;
function filtered() {
  const q = filter.q.toLowerCase();
  return rows.filter(
    (r) =>
      (!filter.file || String(r.file) === filter.file) &&
      (!filter.category || r.category === filter.category) &&
      (!filter.family || r.entry?.family === filter.family) &&
      (!filter.state || (filter.state === 'made' ? !!r.entry : filter.state === 'missing' ? !r.entry : !!r.entry && (filter.state === 'unmarked' ? !marks[r.entry.id]?.verdict : marks[r.entry.id]?.verdict === filter.state))) &&
      (!q || [r.id, r.name, r.text, r.entry?.id, r.entry?.name.en, r.entry?.name.fr].some((s) => s?.toLowerCase().includes(q)))
  );
}

const wall = h('main', { class: 'cat-wall' });
const grid = h('div', { class: 'cat-grid' });
const counter = h('span', { class: 'cat-count' });
const pager = h('div', { class: 'cat-pager' });
function choice(label: string, options: Array<[string, string]>, key: 'file' | 'category' | 'family' | 'state') {
  const sel = h('select', { class: 'select', 'aria-label': label });
  sel.add(new Option(label, ''));
  for (const [v, t] of options) sel.add(new Option(t, v, false, v === filter[key]));
  sel.onchange = () => {
    filter[key] = sel.value;
    if (key === 'file' || key === 'state') query.set(key, sel.value || null);
    page = 0;
    draw();
  };
  return sel;
}
const same = (list: string[]) => [...new Set(list)].sort().map((x): [string, string] => [x, x]);
const search = h('input', { class: 'input', type: 'search', placeholder: 'Search names and prompts', 'aria-label': 'Search' });
search.oninput = () => {
  filter.q = search.value.trim();
  page = 0;
  draw();
};
const copy = h('button', { class: 'btn', type: 'button' }, 'Copy my marks');
copy.onclick = async () => {
  await navigator.clipboard.writeText(marksText());
  copy.textContent = 'Copied';
  setTimeout(() => (copy.textContent = 'Copy my marks'), 1500);
};
wall.append(
  h(
    'div',
    { class: 'cat-bar' },
    counter,
    search,
    choice('Every file', ['Weapons and armour', 'Staves, orbs, rings', 'Potions, scrolls, runes', 'Dungeon to shoals', 'Spiders to last realm', 'Abyss, hells, uniques'].map((t, i): [string, string] => [String(i + 1), `${i + 1}. ${t}`]), 'file'),
    choice('Every category', same(rows.map((r) => r.category)), 'category'),
    choice('Every family', same(CATALOGUE.map((e) => e.family)), 'family'),
    choice('Any state', [['made', 'Made'], ['missing', 'Not made yet'], ['unmarked', 'Made, not marked'], ['good', 'Marked good'], ['redo', 'Marked redo']], 'state'),
    copy
  ),
  grid,
  pager
);
document.body.append(wall);

// A card's picture is the packed model itself, drawn once by a small second renderer.
const thumbs = new Map<string, Promise<string>>();
let small: THREE.WebGLRenderer | null = null;
let line: Promise<unknown> = Promise.resolve();
function thumb(e: CatalogueEntry): Promise<string> {
  let p = thumbs.get(e.id);
  if (!p) {
    p = line.then(() => drawThumb(e));
    line = p.catch(() => undefined);
    thumbs.set(e.id, p);
  }
  return p;
}
const small3 = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(26, 1, 0.01, 50) };
async function drawThumb(e: CatalogueEntry): Promise<string> {
  if (!small) {
    small = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    small.setSize(336, 336, false);
    small.toneMapping = THREE.ACESFilmicToneMapping;
    small.toneMappingExposure = 1.25;
    small3.scene.environment = new THREE.PMREMGenerator(small).fromScene(new RoomEnvironment(), 0.04).texture;
    small3.scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight('#ffe2bc', 2.6);
    key.position.set(2, 4, 4);
    const rim = new THREE.DirectionalLight('#ff9a5a', 1.6);
    rim.position.set(-3, 3, -3);
    small3.scene.add(key, rim);
  }
  const s = await make(e);
  s.root.rotation.y = e.kind === 'creature' ? 0.45 : 0.5;
  small3.scene.add(s.root);
  s.root.updateMatrixWorld(true);
  // a creature's own height; an item's box
  const box = s.rig ? new THREE.Box3(new THREE.Vector3(-0.42, 0, -0.42), new THREE.Vector3(0.42, s.height, 0.42)) : new THREE.Box3().setFromObject(s.root);
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  const d = (r / Math.sin(((26 / 2) * Math.PI) / 180)) * 0.93;
  small3.camera.position.set(c.x, c.y + d * 0.24, c.z + d * 0.97);
  small3.camera.lookAt(c);
  small.render(small3.scene, small3.camera);
  const url = small.domElement.toDataURL('image/webp', 0.85);
  s.dispose();
  return url;
}

const seen = new IntersectionObserver((list) => {
  for (const i of list) {
    if (!i.isIntersecting) continue;
    seen.unobserve(i.target);
    const e = byId.get((i.target as HTMLElement).dataset.entry!)!;
    thumb(e).then(
      (src) => i.target.replaceChildren(h('img', { src, alt: '' })),
      () => (i.target.textContent = 'Model missing')
    );
  }
});

function draw() {
  const list = filtered();
  const made = rows.filter((r) => r.entry).length;
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  page = Math.min(page, pages - 1);
  counter.textContent = `${made} of ${rows.length} made${list.length === rows.length ? '' : `, ${list.length} shown`}`;
  // the made ones first, so the first page always has something to look at
  const order = [...list].sort((a, b) => Number(!!b.entry) - Number(!!a.entry));
  grid.replaceChildren(
    ...order.slice(page * PAGE, (page + 1) * PAGE).map((r) => {
      const e = r.entry;
      const pic = h('div', { class: 'cat-pic', dataset: e ? { entry: e.id } : {} }, e ? '…' : 'Not made yet');
      if (e) seen.observe(pic);
      const label = h('div', { class: 'cat-label' }, h('b', null, e ? e.name.en : r.name), h('span', null, e ? r.name : r.category));
      if (!e) return h('div', { class: 'cat-card empty', title: r.text }, pic, label);
      return h('button', { class: `cat-card ${marks[e.id]?.verdict ?? ''}`, type: 'button', title: r.text, onclick: () => void show(e.id) }, pic, label);
    })
  );
  const turn = (d: number) => {
    page += d;
    draw();
    wall.scrollTop = 0;
  };
  pager.replaceChildren(
    h('button', { class: 'btn', type: 'button', disabled: page === 0, onclick: () => turn(-1) }, 'Previous page'),
    `Page ${page + 1} of ${pages}`,
    h('button', { class: 'btn', type: 'button', disabled: page >= pages - 1, onclick: () => turn(1) }, 'Next page')
  );
}
draw();
const first = query.get('show');
if (first) await show(first);

// ---------------------------------------------------------------- the loop

let paused = false;
let simT = 0;
/** Play a clip and freeze `t` seconds into it (for screenshots); no clip resumes. */
const scrub = (a: RigAnim | null, t = 0, yaw = 0) => {
  paused = a !== null;
  if (!a || !shown?.rig) return;
  shown.root.rotation.y = yaw;
  shown.rig.play(a);
  for (let k = 0; k < t / 0.02; k++) shown.rig.update(0.02, (simT += 0.02));
};
Object.assign(window, { __show: show, __scrub: scrub });
const info = readout();
const clock = new THREE.Timer();
let frames = 0;
renderer.info.autoReset = false;
function loop() {
  requestAnimationFrame(loop);
  clock.update();
  if (!shown) return info('');
  const dt = clock.getDelta();
  if (!paused) {
    simT += dt;
    shown.rig?.update(dt, simT);
    hero?.update(dt, simT);
    if (turning) shown.root.rotation.y += dt * 0.6;
  }
  controls.update();
  renderer.info.reset();
  post.render(dt);
  if (frames++ % 30 === 0) info(`quality ${quality} · ${drawStats(renderer)}`);
}
loop();
