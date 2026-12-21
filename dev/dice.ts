// Dev preview for the dice tray at its two sizes (dashboard: /dev/#/dice).
import { panel, query, readout } from './kit/page';
import { audio } from '../src/game/audio';
import { countBlocks, countHits, RUNE_FACES } from '../src/engine/dice';
import { DiceTray, type DieSpec } from '../src/render/dice3d';

let soundOn = true;
const a = new DiceTray(document.getElementById('a') as HTMLCanvasElement, {
  onBounce: (intensity, pan, kind) => {
    if (soundOn) audio.playDiceClack(intensity, pan, kind);
  },
});
const b = new DiceTray(document.getElementById('b') as HTMLCanvasElement);
const pick = () => RUNE_FACES[Math.floor(Math.random() * 6)];
const log = readout();
let reducedMotion = query.flag('rm');

async function go(dice: DieSpec[], opts: Parameters<DiceTray['roll']>[1] = {}) {
  if (soundOn) audio.unlock();
  const faces = dice.map((d) => (d.kind === 'rune' ? `${d.side}:${d.face}` : d.value)).join('  ');
  log(faces);
  const t0 = performance.now();
  await Promise.all([a.roll(dice, { reducedMotion, ...opts }), b.roll(dice, { reducedMotion, ...opts })]);
  log(`${faces}\nsettled in ${Math.round(performance.now() - t0)} ms`);
  const hits = dice.map((d, i) => (d.kind === 'rune' && d.side === 'hero' && countHits([d.face]) ? i : -1)).filter((i) => i >= 0);
  const blocks = dice.map((d, i) => (d.kind === 'rune' && d.side === 'foe' && countBlocks([d.face], 'foe') ? i : -1)).filter((i) => i >= 0);
  for (const t of [a, b]) {
    t.highlight(hits, 'hit');
    t.highlight(blocks, 'block');
  }
}
const hero = (n: number): DieSpec[] => Array.from({ length: n }, () => ({ kind: 'rune', face: pick(), side: 'hero' }));
const foe = (n: number): DieSpec[] => Array.from({ length: n }, () => ({ kind: 'rune', face: pick(), side: 'foe' }));
const d6 = (): DieSpec => ({ kind: 'd6', value: 1 + Math.floor(Math.random() * 6) });

const ui = panel('Dice');
const roll = ui.section('Roll');
roll.button('Hero, 4 dice', () => go(hero(4)));
roll.button('Hero 3 + foe 3', () => go([...hero(3), ...foe(3)]));
roll.button('Two d6', () => go([d6(), d6()]));
roll.button('All eight shapes', () => go([...hero(4), ...foe(4)], { shapes: true }));
roll.button('Fast roll', () => go(hero(3), { fast: true }));
const motion = ui.section('Motion & Audio');
motion.switch('Reduced motion', reducedMotion, (on) => {
  reducedMotion = on;
  query.set('rm', on);
});
motion.switch('Sound', soundOn, (on) => {
  soundOn = on;
  if (on) audio.unlock();
});

Object.assign(window, { go, hero, foe, trays: [a, b] });
void go([...hero(4), ...foe(4)]);
