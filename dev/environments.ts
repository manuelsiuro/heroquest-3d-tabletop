// Dev preview of the settings: every quest with its whole map revealed
// (dashboard: /dev/#/environments, or /dev/environments.html?quest=2&q=high&view=iso&light=1).
// Whole map frames the board from above, the work light lights it evenly (the game lights only
// what is near), and the game's camera keys move the view.
import { panel, query, readout } from './kit/page';
import { questById, QUESTS } from '../src/content/quests';
import { newCampaign } from '../src/engine/campaign';
import { terrainCode } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { loadFigures, questFigures } from '../src/render/models';
import * as THREE from 'three';
import { CameraView, World } from '../src/render/scene/world';
import { qualitySelect, startQuality } from './stage';

let quality = startQuality('high');
let view = (query.get('view') as CameraView | null) ?? 'iso';
let current = Math.min(QUESTS.length - 1, Math.max(0, Number(query.get('quest') ?? 0) || 0));
const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = readout();
const party = newCampaign().party;
let world: World | null = null;

async function show(index: number) {
  current = index;
  const quest = QUESTS[index];
  await loadFigures(questFigures(quest, party.map((h) => h.cls)));
  world?.dispose();
  world = new World(canvas, { quality, reducedMotion: query.flag('rm'), shake: false, onPick: () => {} });
  const s = createGame(quest, party, 7);
  const all = new Uint8Array(quest.map.length * quest.map[0].length).fill(1);
  s.explored = Array.from(all);
  world.load(s, all);
  // a preview may look at the whole board from far away
  world.controls.maxDistance = 80;
  world.scene.add(workLight);
  world.setView(view);
  Object.assign(window, { __world: world, __state: () => s });
  info(`${quest.id} · setting: ${quest.biome} · quality ${quality}`);
  query.set('quest', index);
}

/** The whole board from above, filling the window. */
function wholeMap() {
  if (!world) return;
  const q = QUESTS[current];
  const w = q.map[0].length;
  const h = q.map.length;
  world.focus((w - 1) / 2, (h - 1) / 2, true);
  const cam = world.camera;
  const polar = 0.3;
  const fit = Math.max(h, w / cam.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
  const t = world.controls.target;
  cam.position.copy(t).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(fit * 1.08, polar, 0)));
  world.controls.update();
}

/** Lights the whole board evenly: the game lights only the rooms near the view. */
const workLight = new THREE.HemisphereLight('#fff1dc', '#3a3430', 0);

const ui = panel('Environments');
const scene = ui.section('Scene');
scene.select(
  'Quest',
  QUESTS.map((q, i) => `${i} · ${q.id} (${q.biome})`),
  `${current} · ${QUESTS[current].id} (${QUESTS[current].biome})`,
  (v) => void show(Number(v.split(' ')[0])),
);
scene.select('Camera', ['table', 'iso', 'top'] as const, view, (v) => {
  view = v;
  query.set('view', v);
  world?.setView(v);
});
qualitySelect(scene, quality, (q) => {
  quality = q;
  void show(current);
});
scene.switch('Reduced motion', query.flag('rm'), (on) => {
  query.set('rm', on);
  void show(current);
});
const look = ui.section('Look');
look.button('Whole map', wholeMap);
look.button('Starting room', () => {
  const q = QUESTS[current];
  const [x, y] = q.start[0];
  world?.focus(x, y, true);
  world?.setView(view);
});
look.switch('Work light', query.flag('light'), (on) => {
  query.set('light', on);
  workLight.intensity = on ? 2.2 : 0;
});
workLight.intensity = query.flag('light') ? 2.2 : 0;
look.note('Drag to turn, right-drag to move, wheel to zoom. Keys: arrows or WASD move, Q and E turn, + and − zoom.');

// the game's camera keys
addEventListener('keydown', (e) => {
  if (!world || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea')) return;
  const keys: Record<string, () => void> = {
    ArrowLeft: () => world!.pan(-1, 0),
    KeyA: () => world!.pan(-1, 0),
    ArrowRight: () => world!.pan(1, 0),
    KeyD: () => world!.pan(1, 0),
    ArrowUp: () => world!.pan(0, 1),
    KeyW: () => world!.pan(0, 1),
    ArrowDown: () => world!.pan(0, -1),
    KeyS: () => world!.pan(0, -1),
    KeyQ: () => world!.rotate(Math.PI / 8),
    KeyE: () => world!.rotate(-Math.PI / 8),
    Equal: () => world!.zoom(0.85),
    NumpadAdd: () => world!.zoom(0.85),
    Minus: () => world!.zoom(1.18),
    NumpadSubtract: () => world!.zoom(1.18),
  };
  const f = keys[e.code];
  if (f) {
    e.preventDefault();
    f();
  }
});
// the hazards, to look at without playing: cracks and their fall, falling masonry, rising water
const tiles = () => {
  const s = (window as unknown as { __state: () => import('../src/engine/types').GameState }).__state();
  const q = questById(s.questId);
  const w = q.map[0].length;
  const out: number[] = [];
  q.map.forEach((row, y) => [...row].forEach((c, x) => c !== '#' && out.push(y * w + x)));
  return { s, w, out };
};
let cracked: number[] = [];
const hz: Array<[string, () => void]> = [
  ['Collapse', () => world?.collapseBegin()],
  [
    'Cracks',
    () => {
      const { out } = tiles();
      cracked = out.filter((_, i) => i % 5 === 0).slice(0, 24);
      world?.addCracks(cracked);
    },
  ],
  ['Fall', () => void world?.terrainChange(cracked, 'chasm')],
  [
    'Masonry',
    () => {
      const { out } = tiles();
      cracked = out.slice(40, 43);
      world?.markMasonry(cracked);
    },
  ],
  [
    'Stones',
    () => {
      void world?.masonryFall(cracked).then(() => world?.terrainChange(cracked, 'rubble'));
    },
  ],
  [
    'Flood',
    () => {
      const { s, out, w } = tiles();
      const water = terrainCode('water');
      const wet = new Set(out.filter((i) => s.terrain[i] === water));
      const next = out.filter((i) => !wet.has(i) && [i - 1, i + 1, i - w, i + w].some((j) => wet.has(j))).slice(0, 6);
      next.forEach((i) => (s.terrain[i] = water));
      void world?.terrainChange(next, 'water');
    },
  ],
];
const hazards = ui.section('Hazards');
for (const [name, fn] of hz) hazards.button(name, fn);
hazards.note('Cracks, then Fall: a chasm opens. Masonry, then Stones: rubble falls. Flood: the water spreads.');
void show(current);
