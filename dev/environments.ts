// Dev preview of the settings: every quest with its whole map revealed.
// `npx vite --port 5291` → /dev/environments.html?quest=2&q=high&view=iso
import { QUESTS } from '../src/content/quests';
import { newCampaign } from '../src/engine/campaign';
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
void show(Number(params.get('quest') ?? 0));
