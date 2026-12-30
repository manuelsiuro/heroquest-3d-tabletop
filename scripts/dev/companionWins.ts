// How a company fares when some of its heroes are companions (bot/companion.ts) and the bot plays the others:
// Usage: npx tsx scripts/dev/companionWins.ts [seeds=30] [region=vale]
import { companionTurn } from '../../bot/companion';
import { kitFor } from '../../bot/bot';
import type { BotRun } from '../../bot/run';
import { heroTurn } from '../../bot/turn';
import { chaptersOf } from '../../src/content/world/regions';
import type { RegionId } from '../../src/content/world/region';
import { onBoard } from '../../src/engine/queries';
import { step } from '../../src/engine/reducer';
import { createGame } from '../../src/engine/state';
import type { HeroClass, QuestDef } from '../../src/engine/types';

const seeds = Number(process.argv[2] ?? 30);
const region = (process.argv[3] ?? 'vale') as RegionId;
/** Who the companions are, by how many people play. */
const SPLITS: Array<[string, HeroClass[][]]> = [
  ['4 players', [[]]],
  ['2 players', [['ranger', 'arcanist'], ['sellsword', 'runesmith'], ['sellsword', 'arcanist'], ['runesmith', 'ranger']]],
  ['1 player', [['runesmith', 'ranger', 'arcanist'], ['sellsword', 'runesmith', 'ranger']]],
];

function play(q: QuestDef, seed: number, theirs: ReadonlySet<HeroClass>): BotRun {
  const run: BotRun = { state: createGame(q, kitFor(q.order, seed), seed), events: [], actions: [] };
  for (let n = 0; run.state.phase === 'heroes' && run.state.round <= 90 && n < 4000; n++) {
    const waits = run.state.heroes.filter((h) => onBoard(h) && !h.turn.done);
    const next = waits.find((h) => !theirs.has(h.id)) ?? waits[0];
    if (run.state.active !== next.id) run.state = step(run.state, { a: 'select', hero: next.id }).state;
    if (!theirs.has(next.id)) heroTurn(run);
    else {
      const own: BotRun = { state: run.state, events: [], actions: [] };
      companionTurn(own, theirs);
      run.state = own.state;
    }
  }
  return run;
}

for (const q of chaptersOf({ region })) {
  const cells = SPLITS.map(([, splits]) => {
    let won = 0;
    let fallen = 0;
    let rounds = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const { state } = play(q, seed, new Set(splits[seed % splits.length]));
      if (state.phase === 'won') {
        won++;
        rounds += state.round;
      }
      fallen += state.heroes.filter((h) => !h.alive).length;
    }
    return `${String(Math.round((won / seeds) * 100)).padStart(4)}% ${(fallen / seeds).toFixed(2)} fallen ${(rounds / Math.max(1, won)).toFixed(0).padStart(3)} rounds`;
  });
  console.log(q.id.padEnd(16), cells.join('  |  '));
}
console.log(SPLITS.map(([name]) => name).join(', '));
