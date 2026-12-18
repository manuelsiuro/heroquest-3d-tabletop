import { countBlocks, countHits } from '../src/engine/dice';
import type { Face } from '../src/engine/types';
import { DiceTray, type DieSpec } from '../src/render/dice3d';

const a = new DiceTray(document.getElementById('a') as HTMLCanvasElement);
const b = new DiceTray(document.getElementById('b') as HTMLCanvasElement);
const faces: Face[] = ['blade', 'blade', 'blade', 'sun', 'moon', 'star'];
const pick = () => faces[Math.floor(Math.random() * 6)];
const log = document.getElementById('log')!;

async function go(dice: DieSpec[], opts: Parameters<DiceTray['roll']>[1] = {}) {
  log.textContent = dice.map((d) => (d.kind === 'rune' ? `${d.side}:${d.face}` : d.value)).join('  ');
  const t0 = performance.now();
  await Promise.all([a.roll(dice, opts), b.roll(dice, opts)]);
  log.textContent += `  (${Math.round(performance.now() - t0)} ms)`;
  const hits = dice.map((d, i) => (d.kind === 'rune' && d.side === 'hero' && countHits([d.face]) ? i : -1)).filter((i) => i >= 0);
  const blocks = dice.map((d, i) => (d.kind === 'rune' && d.side === 'foe' && countBlocks([d.face], 'foe') ? i : -1)).filter((i) => i >= 0);
  for (const t of [a, b]) {
    t.highlight(hits, 'hit');
    t.highlight(blocks, 'block');
  }
}
const hero = (n: number): DieSpec[] => Array.from({ length: n }, () => ({ kind: 'rune', face: pick(), side: 'hero' }));
const foe = (n: number): DieSpec[] => Array.from({ length: n }, () => ({ kind: 'rune', face: pick(), side: 'foe' }));
document.getElementById('r')!.onclick = () => go(hero(4));
document.getElementById('f')!.onclick = () => go([...hero(3), ...foe(3)]);
document.getElementById('d')!.onclick = () => go([{ kind: 'd6', value: 1 + Math.floor(Math.random() * 6) }, { kind: 'd6', value: 1 + Math.floor(Math.random() * 6) }]);
document.getElementById('e')!.onclick = () => go([...hero(4), ...foe(4)], { shapes: true });
document.getElementById('fast')!.onclick = () => go(hero(3), { fast: true });
document.getElementById('rm')!.onclick = () => go(hero(3), { reducedMotion: true });
(window as unknown as { go: typeof go; hero: typeof hero; foe: typeof foe }).go = go;
Object.assign(window, { hero, foe, trays: [a, b] });
go([...hero(4), ...foe(4)]);
