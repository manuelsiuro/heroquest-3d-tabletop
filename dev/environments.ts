// Dev preview of the settings: every quest with its whole map revealed.
// `npx vite --port 5291` → /dev/environments.html?quest=2&q=high&view=iso
import { questById, QUESTS } from '../src/content/quests';
import { newCampaign } from '../src/engine/campaign';
import { terrainCode } from '../src/engine/queries';
import { createGame } from '../src/engine/state';
import { loadFigures, questFigures } from '../src/render/models';
import { CameraView, World } from '../src/render/scene/world';
import type { Quality } from '../src/render/types';

const params = new URLSearchParams(location.search);
const quality = (params.get('q') as Quality) ?? 'high';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const ui = document.getElementById('ui')!;
const info = document.getElementById('info')!;
const party = newCampaign().party;
let world: World | null = null;

async function show(index: number) {
  const quest = QUESTS[index];
  await loadFigures(questFigures(quest, party.map((h) => h.cls)));
  world?.dispose();
  world = new World(canvas, { quality, reducedMotion: params.get('rm') === '1', shake: false, onPick: () => {} });
  const s = createGame(quest, party, 7);
  const all = new Uint8Array(quest.map.length * quest.map[0].length).fill(1);
  s.explored = Array.from(all);
  world.load(s, all);
  world.setView((params.get('view') as CameraView) ?? 'iso');
  Object.assign(window, { __world: world, __state: () => s });
  info.textContent = `${quest.id} · setting: ${quest.biome} · quality ${quality}`;
  history.replaceState(null, '', `?quest=${index}&q=${quality}${params.get('view') ? '&view=' + params.get('view') : ''}`);
}

QUESTS.forEach((q, i) => {
  const b = document.createElement('button');
  b.textContent = `${i} · ${q.biome}`;
  b.onclick = () => void show(i);
  ui.appendChild(b);
});
for (const v of ['table', 'iso', 'top'] as CameraView[]) {
  const b = document.createElement('button');
  b.textContent = v;
  b.onclick = () => world?.setView(v);
  ui.appendChild(b);
}
// 0.9 hazards, to look at without playing: cracks and their fall, falling masonry, rising water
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
  ['collapse', () => world?.collapseBegin()],
  [
    'cracks',
    () => {
      const { out } = tiles();
      cracked = out.filter((_, i) => i % 5 === 0).slice(0, 24);
      world?.addCracks(cracked);
    },
  ],
  ['fall', () => void world?.terrainChange(cracked, 'chasm')],
  [
    'masonry',
    () => {
      const { out } = tiles();
      cracked = out.slice(40, 43);
      world?.markMasonry(cracked);
    },
  ],
  [
    'stones',
    () => {
      void world?.masonryFall(cracked).then(() => world?.terrainChange(cracked, 'rubble'));
    },
  ],
  [
    'flood',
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
for (const [name, fn] of hz) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = fn;
  ui.appendChild(b);
}
void show(Number(params.get('quest') ?? 0));
