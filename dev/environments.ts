// Dev preview of the settings: every quest with its whole map revealed, and generated delve
// floors up to the 256×256 colossal map (dashboard: /dev/#/environments, or
// /dev/environments.html?quest=2&q=high&view=iso&light=1; `quest` may be a delve id).
// Whole map frames the board from above, the work light lights it evenly (the game lights only
// what is near), and the game's camera keys move the view. The readout counts what a frame
// costs: draw calls, triangles, the frame's CPU time and the frame rate.
import { panel, query, readout } from './kit/page';
import { CHAPTERS, questById, QUESTS } from '../src/content/quests';
import type { BoardWeather } from '../src/content/world/weather';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { isWorld, placeQuestId, WILD_KINDS, WILDS, wildId } from '../src/content/world/ids';
import { newCampaign } from '../src/engine/campaign';
import { terrainCode, visibleOf } from '../src/engine/queries';
import { delveId, isDelve } from '../src/content/delve/spec';
import { boardOf } from '../src/engine/board';
import { columnRoom } from '../src/render/scene/boardPlan';
import { createGame } from '../src/engine/state';
import { ROOM_SHAPES, type GameState } from '../src/engine/types';
import { loadFigures, gameFigures } from '../src/render/models';
import * as THREE from 'three';
import { CameraView, World } from '../src/render/scene/world';
import { qualitySelect, startQuality } from './stage';

let quality = startQuality('high');
let view = (query.get('view') as CameraView | null) ?? 'iso';
/** Every land's chapters (Harrow Vale's first: they keep their numbers), then delve floors of each size, the room shape gallery (every shape in turn), and the two stress maps. */
const SCENES = [
  ...QUESTS.map((q) => q.id),
  ...[...CHAPTERS.keys()].filter((id) => !QUESTS.some((q) => q.id === id)),
  // the lands: their places, and an ambush of each kind on each kind of country
  ...[...WORLD_QUESTS.values()].map((q) => placeQuestId(q.id, Math.max(1, q.order))),
  ...WILDS.flatMap((land) => WILD_KINDS.map((_, k) => wildId(land, 3, 5 + k))),
  delveId({ size: 'long', floors: 3, floor: 0, seed: 1 }),
  delveId({ size: 'vast', floors: 3, floor: 1, seed: 1 }),
  delveId({ size: 'vast', floors: 3, floor: 2, seed: 1 }),
  delveId({ size: 'huge', floors: 3, floor: 1, seed: 1 }),
  delveId({ size: 'shapes', floors: 1, floor: 0, seed: 1 }),
  delveId({ size: 'stress', floors: 1, floor: 0, seed: 1 }),
  delveId({ size: 'colossal', floors: 1, floor: 0, seed: 1 }),
];
const asked = query.get('quest') ?? '0';
// any board of the vale may be asked for by its id, an ambush of any seed too
if (isWorld(asked) && !SCENES.includes(asked)) SCENES.push(asked);
let current = SCENES.includes(asked) ? SCENES.indexOf(asked) : Math.min(SCENES.length - 1, Math.max(0, Number(asked) || 0));
/** Off: the fog of war as a game starts (only what the company sees is drawn and explored). */
let revealAll = query.get('fog') !== '1';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const info = readout();
const party = newCampaign().party;
let world: World | null = null;
/** The game the world shows. */
let state: GameState | null = null;

async function show(index: number) {
  current = index;
  const quest = questById(SCENES[index]);
  const s = createGame(quest, party, 7, { hour: Number(query.get('hour') ?? 1) });
  await loadFigures(gameFigures(s));
  world?.dispose();
  world = new World(canvas, { quality, reducedMotion: query.flag('rm'), shake: false, weather: (query.get('weather') as BoardWeather | null) ?? undefined, onPick: () => {} });
  const t0 = performance.now();
  if (revealAll) {
    const all = new Uint8Array(quest.map.length * quest.map[0].length).fill(1);
    s.explored = Array.from(all);
    world.load(s, all);
  } else world.load(s, visibleOf(s));
  loadMs = performance.now() - t0;
  hookFrame(world);
  // a preview may look at the whole board from far away
  world.controls.maxDistance = 80;
  world.scene.add(workLight);
  world.setView(view);
  state = s;
  Object.assign(window, { __world: world, __state: () => state });
  label = `${quest.id} · ${quest.map[0].length}×${quest.map.length} · setting: ${quest.biome} · quality ${quality}`;
  info(label);
  query.set('quest', index < QUESTS.length ? index : SCENES[index]);
}

// ---------------------------------------------------------------- what a frame costs

let label = '';
let loadMs = 0;
/** CPU time of the World's own frame (update and render calls), in ms, smoothed. */
let cpuMs = 0;
function hookFrame(w: World) {
  const host = w as unknown as { frame: (now: number) => void };
  const own = host.frame;
  host.frame = (now: number) => {
    const t = performance.now();
    own(now);
    cpuMs += (performance.now() - t - cpuMs) * 0.1;
  };
  w.renderer.info.autoReset = false;
}
let frames = 0;
let fps = 60;
let lastNow = 0;
const stats = { calls: 0, triangles: 0 };
/** A big board's chunks built now, of all. */
const chunks = () => {
  const c = world?.chunkStats;
  return c ? ` · chunks ${c.built}/${c.of}` : '';
};
function measure(now: number) {
  requestAnimationFrame(measure);
  if (lastNow) fps += (1000 / Math.max(1, now - lastNow) - fps) * 0.05;
  lastNow = now;
  if (!world) return;
  const r = world.renderer.info.render;
  // one frame's worth: the World draws once per animation frame, this runs once per frame too
  stats.calls = r.calls;
  stats.triangles = r.triangles;
  world.renderer.info.reset();
  if (frames++ % 20 === 0) {
    info(
      `${label}\n${stats.calls} draw calls · ${(stats.triangles / 1e6).toFixed(2)} M triangles · CPU ${cpuMs.toFixed(1)} ms/frame · ${fps.toFixed(0)} fps · built in ${loadMs.toFixed(0)} ms${chunks()}`,
    );
  }
  Object.assign(window, { __stats: () => ({ ...stats, cpuMs, fps, loadMs }) });
}
requestAnimationFrame(measure);

/** The whole board from above, filling the window. */
function wholeMap() {
  if (!world) return;
  const q = questById(SCENES[current]);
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
const sceneName = (id: string, i: number) => `${i} · ${id}${CHAPTERS.has(id) ? ` (${CHAPTERS.get(id)!.biome})` : ''}`;
scene.select(
  'Quest',
  SCENES.map(sceneName),
  sceneName(SCENES[current], current),
  (v) => void show(Number(v.split(' ')[0])),
);
// an open-air board at the four watches and under any sky
const HOURS = ['morning', 'noon', 'dusk', 'night'];
scene.select('Hour', HOURS, HOURS[Number(query.get('hour') ?? 1)], (v) => {
  query.set('hour', HOURS.indexOf(v));
  void show(current);
});
scene.select('Weather', ['clear', 'mist', 'rain', 'snow', 'sand', 'drizzle'], query.get('weather') ?? 'clear', (v) => {
  query.set('weather', v);
  void show(current);
});
scene.switch('Fog as in the game', !revealAll, (on) => {
  revealAll = !on;
  query.set('fog', on);
  void show(current);
});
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
  const q = questById(SCENES[current]);
  const [x, y] = q.start[0];
  world?.focus(x, y, true);
  world?.setView(view);
});
// a generated floor: point the camera at a room of a shape (the room shape gallery has each one)
look.select('Room shape', ['—', ...ROOM_SHAPES], '—', (v) => {
  const q = questById(SCENES[current]);
  const ch = Object.entries(q.roomShapes ?? {}).find(([, sh]) => sh === v)?.[0];
  const y = ch ? q.map.findIndex((row) => row.includes(ch)) : -1;
  if (y < 0) return;
  world?.focus(q.map[y].indexOf(ch!), y, true);
  world?.setView(view);
});
// a generated floor's pillars stand as carved columns: look past the next one, so it fades (the cutaway's columnFade)
let column = -1;
look.button('Next column', () => {
  const q = questById(SCENES[current]);
  if (!world || !isDelve(q.id)) return;
  const b = boardOf(q);
  const list: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) if (columnRoom(b, i) > 0) list.push(i);
  if (!list.length) return;
  column = (column + 1) % list.length;
  const x = list[column] % b.w;
  const y = (list[column] - x) / b.w;
  // the tile behind it as the camera looks (world x is the tile's x, world z its y)
  const to = world.camera.position.clone().sub(world.controls.target);
  const [dx, dy] = Math.abs(to.x) > Math.abs(to.z) ? [-Math.sign(to.x), 0] : [0, -Math.sign(to.z)];
  world.focus(x + dx, y + dy, true);
  Object.assign(window, { __column: { n: column + 1, of: list.length, x, y } });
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
  const s = state!;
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
// for scripts that look at many boards in a row; a place goes by its name alone
Object.assign(window, {
  __show: (id: string, look: Record<string, string | number | null>) => {
    for (const [k, v] of Object.entries(look)) query.set(k, v);
    const at = SCENES.findIndex((s) => s === id || s.startsWith(`${id}@`));
    // (an ambush needs no place in the list: its board comes from its id)
    return show(at < 0 ? SCENES.push(id) - 1 : at);
  },
  __wholeMap: wholeMap,
});
