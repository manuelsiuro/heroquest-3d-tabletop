// The scenery gallery (dashboard: /dev/#/scenery, or /dev/scenery.html?show=orrery): every thing of docs/scenery.md
// as a card, the models made so far drawn by the game's own loader, and one at a time standing in a room.
import { panel, query, readout } from './kit/page';
import './catalogue.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SCENERY_BYTES, type SceneryModel } from '../src/content/scenery';
import { catalogueUrl } from '../src/lib/catalogueUrl';
import { preloadFigures } from '../src/render/models/figureAssets';
import { createGltfRig } from '../src/render/models/gltfRig';
import { createScenery, loadScenery } from '../src/render/models/scenery';
import type { Rig } from '../src/render/types';
import { h } from './kit/dom';
import { markBook } from './kit/marks';
import { thumbnails } from './kit/thumbs';
import { SCENERY_ROWS as rows, type SceneryRow } from './scenerySource';
import { addBoardSlab, addPreviewLights, addWallSegment, createStage, drawStats, qualitySelect, stagePost, startQuality, syncLight } from './stage';

const byId = new Map(rows.map((r) => [r.id, r]));
const marks = markBook('ashen-scenery-marks', (id) => byId.get(id)?.name.concat(` (${id})`) ?? null);

// ---------------------------------------------------------------- the room

const quality = startQuality('high');
const { renderer, scene, camera, controls } = createStage(32);
const post = stagePost(renderer, scene, camera, quality);
addBoardSlab(scene, 6, 6);
addPreviewLights(scene);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const lamps = new THREE.Group();
for (const [x, z, c, i] of [[-1.6, 1.4, '#ffb06a', 5], [1.8, 0.9, '#ffd2a0', 3]] as const) {
  const l = new THREE.PointLight(c, i, 7, 1.6);
  l.position.set(x, 1.7, z);
  lamps.add(l);
}
scene.add(lamps);
/** The stage's own lights: low, a piece is seen by its own flames, as in a dark room. */
function dim(on: boolean) {
  lamps.visible = !on;
  scene.environmentIntensity = on ? 0.12 : 0.4;
}
dim(false);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
const own = new THREE.PointLight('#ffffff', 0, 4.5, 2);
scene.add(own);

const HERO = 'sellsword';
type Piece = NonNullable<ReturnType<typeof createScenery>>;
async function piece(id: string, q = quality): Promise<Piece> {
  await loadScenery([id]);
  const p = createScenery(id, q);
  if (!p) throw new Error(`no model for ${id}`);
  return p;
}
let shown: Piece | null = null;
let current: SceneryRow | null = null;
let hero: Rig | null = null;
let walls = new THREE.Group();
let turning = false;
let ticket = 0;
let sheet = h('aside', { class: 'cat-sheet', hidden: true });
document.body.append(sheet);

/** The wall a piece stands against, or the one its doorway is in. */
function buildWalls(m: SceneryModel) {
  walls.removeFromParent();
  walls = new THREE.Group();
  const into = walls as unknown as THREE.Scene;
  if (m.place === 'door') {
    addWallSegment(into, -2.5, -0.62, 0);
    addWallSegment(into, 0.62, 2.5, 0);
  } else if (m.place === 'solid') addWallSegment(into, -2.5, 2.5, -(m.d ?? 1) / 2 - 0.07);
  else if (m.place === 'wall') addWallSegment(into, -2.5, 2.5, -0.07);
  scene.add(walls);
}

function frame() {
  if (!shown || !current) return;
  shown.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(shown.root);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const d = Math.max(size.length(), hero ? 1.9 : 1.1) * 2.1;
  controls.target.set(hero ? c.x + 0.35 : c.x, c.y, c.z);
  camera.position.set(controls.target.x + d * 0.42, c.y + d * 0.5, c.z + d * 0.76);
  controls.update();
}

async function showHero(on: boolean) {
  hero?.dispose();
  hero = null;
  if (on) {
    await preloadFigures([HERO]);
    hero = createGltfRig(HERO, { seed: 3, quality, reducedMotion: false }, 'hero');
    scene.add(hero.root);
    standHero();
  }
  frame();
}
function standHero() {
  if (!hero || !current?.model) return;
  const { place, w = 1 } = current.model;
  hero.root.position.set(place === 'door' ? 0 : w / 2 + 0.5, 0, place === 'door' ? 0.9 : 0.2);
}

async function show(id: string) {
  const row = byId.get(id);
  if (!row?.model) return;
  const mine = ++ticket;
  const next = await piece(id);
  if (mine !== ticket) return next.dispose();
  shown?.dispose();
  shown = next;
  current = row;
  scene.add(next.root);
  buildWalls(row.model);
  standHero();
  wall.hidden = true;
  sheet.hidden = ui.el.hidden = false;
  opener.hidden = row.model.place !== 'door';
  opener.classList.remove('is-on');
  frame();
  query.set('show', id);
  fillSheet(row, next);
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
function step(d: number) {
  const list = filtered().filter((r) => r.model);
  if (current && list.length) void show(list[(list.indexOf(current) + d + list.length) % list.length].id);
}

function fillSheet(r: SceneryRow, p: Piece) {
  let tris = 0;
  let draws = 0;
  p.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
    draws++;
    tris += m.geometry.index!.count / 3;
  });
  const size = h('dd', null, '…');
  void fetch(catalogueUrl(`scenery/${r.id}.glb`))
    .then((x) => x.blob())
    .then((b) => (size.textContent = `${Math.round(b.size / 1024)} KB of ${SCENERY_BYTES / 1024}`));
  const facts: Array<[string, string | HTMLElement]> = [['Id', r.id], ['Part', r.part], ['Size', r.size], ['Where', r.where.join(', ')], ['Kind', r.kind || 'new'], ['Triangles', String(tris)], ['Draw calls', String(draws)], ['File', size]];
  const fresh = h(
    'aside',
    { class: 'cat-sheet' },
    h('h2', null, r.name),
    h('p', null, r.text),
    h('dl', null, ...facts.flatMap(([k, v]) => [h('dt', null, k), typeof v === 'string' ? h('dd', null, v) : v])),
    ...marks.controls(r.id)
  );
  sheet.replaceWith(fresh);
  sheet = fresh;
}

const ui = panel('Scenery');
const nav = ui.section('Piece');
nav.button('All pieces', back, { title: 'Escape' });
nav.button('Previous', () => step(-1), { title: 'Left arrow' });
nav.button('Next', () => step(1), { title: 'Right arrow' });
nav.button('Turn', (on) => (turning = on), { toggle: true, on: turning });
nav.button('Beside a hero', (on) => void showHero(on), { toggle: true });
nav.button('In the dark', dim, { toggle: true });
const opener = nav.button('Open the door', (on) => shown?.setOpen(on), { toggle: true });
// (the pieces are built at a quality: a change reloads the page)
qualitySelect(nav, quality, () => location.reload());
ui.el.hidden = true;
addEventListener('keydown', (e) => {
  if (!current || (e.target as HTMLElement).matches('input, textarea, select')) return;
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Escape') back();
});

// ---------------------------------------------------------------- the wall of cards

const filter = { part: query.get('part') ?? '', where: query.get('where') ?? '', kind: '', state: query.get('state') ?? '', q: '' };
const KINDS: Array<[string, string, (r: SceneryRow) => boolean]> = [
  ['new', 'New things', (r) => !r.kind.includes('variant')],
  ['variant', 'Variants', (r) => r.kind.includes('variant')],
  ['light', 'Gives light', (r) => r.kind.includes('light')],
  ['moves', 'Moves', (r) => r.kind.includes('moves')],
  ['rule', 'New rule', (r) => r.kind.includes('new rule')],
];
function filtered() {
  const q = filter.q.toLowerCase();
  const kind = KINDS.find(([k]) => k === filter.kind);
  return rows.filter(
    (r) =>
      (!filter.part || r.part === filter.part) &&
      (!filter.where || r.where.includes(filter.where) || r.where.includes('any')) &&
      (!kind || kind[2](r)) &&
      (!filter.state || (filter.state === 'made' ? !!r.model : filter.state === 'missing' ? !r.model : !!r.model && (marks.of(r.id) ?? 'unmarked') === filter.state)) &&
      (!q || `${r.id} ${r.name} ${r.text}`.toLowerCase().includes(q))
  );
}

const wall = h('main', { class: 'cat-wall' });
const grid = h('div', { class: 'cat-grid' });
const counter = h('span', { class: 'cat-count' });
function choice(label: string, options: Array<[string, string]>, key: 'part' | 'where' | 'kind' | 'state') {
  const sel = h('select', { class: 'select', 'aria-label': label });
  sel.add(new Option(label, ''));
  for (const [v, t] of options) sel.add(new Option(t, v, false, v === filter[key]));
  sel.onchange = () => {
    filter[key] = sel.value;
    query.set(key, sel.value || null);
    draw();
  };
  return sel;
}
const each = (list: string[]) => [...new Set(list)].map((x): [string, string] => [x, x]);
const search = h('input', { class: 'input', type: 'search', placeholder: 'Search names and descriptions', 'aria-label': 'Search' });
search.oninput = () => {
  filter.q = search.value.trim();
  draw();
};
wall.append(
  h(
    'div',
    { class: 'cat-bar' },
    counter,
    search,
    choice('Every part', each(rows.map((r) => r.part)), 'part'),
    choice('Everywhere', each(rows.flatMap((r) => r.where).filter((w) => w !== 'any').sort()), 'where'),
    choice('Every kind', KINDS.map(([v, t]) => [v, t]), 'kind'),
    choice('Any state', [['made', 'Made'], ['missing', 'No model (grounds)'], ['unmarked', 'Made, not marked'], ['good', 'Marked good'], ['redo', 'Marked redo']], 'state'),
    marks.copyButton()
  ),
  grid
);
document.body.append(wall);

const picture = thumbnails(
  async (id) => {
    const p = await piece(id, 'high');
    p.update?.(0, 0);
    return p;
  },
  () => -0.4,
  0.42
);

function draw() {
  const list = filtered();
  counter.textContent = `${rows.filter((r) => r.model).length} of ${rows.length} are models, the grounds are drawn in code${list.length === rows.length ? '' : `, ${list.length} shown`}`;
  // the made ones first
  const order = [...list].sort((a, b) => Number(!!b.model) - Number(!!a.model));
  grid.replaceChildren(
    ...order.map((r) => {
      const label = h('div', { class: 'cat-label' }, h('b', null, r.name), h('span', null, r.model ? r.part.slice(3) : r.text));
      if (!r.model) return h('div', { class: 'cat-card empty' }, label);
      return h('button', { class: `cat-card ${marks.of(r.id) ?? ''}`, type: 'button', title: r.text, onclick: () => void show(r.id) }, picture(r.id), label);
    })
  );
}
draw();
const first = query.get('show');
if (first) await show(first);

// ---------------------------------------------------------------- the loop

Object.assign(window, { __show: show });
const info = readout();
const clock = new THREE.Timer();
let frames = 0;
renderer.info.autoReset = false;
function loop() {
  requestAnimationFrame(loop);
  clock.update();
  if (!shown) return info('');
  const dt = clock.getDelta();
  const t = clock.getElapsed();
  shown.update?.(dt, t);
  hero?.update(dt, t);
  if (turning) shown.root.rotation.y += dt * 0.6;
  if (shown.light) syncLight(own, shown.light, shown.root);
  else own.intensity = 0;
  controls.update();
  renderer.info.reset();
  post.render(dt);
  if (frames++ % 30 === 0) info(`quality ${quality} · ${drawStats(renderer)}`);
}
loop();
