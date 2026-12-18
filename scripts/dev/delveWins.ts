// The bot's win rate on delve floors (each floor alone, with the kit of a company at its depth).
// Usage: npx tsx scripts/dev/delveWins.ts [size=long] [floors=3] [seeds=10] [maxRounds=80]
import { questById } from '../../src/content/quests';
import { delveId, type DelveSize } from '../../src/content/delve/spec';
import { kitFor, playQuest } from '../../tests/bot';

const size = (process.argv[2] ?? 'long') as DelveSize;
const floors = Number(process.argv[3] ?? 3);
const seeds = Number(process.argv[4] ?? 10);
const maxRounds = Number(process.argv[5] ?? 80);
for (let floor = 0; floor < floors; floor++) {
  let wins = 0;
  let rounds = 0;
  let deaths = 0;
  const t = performance.now();
  for (let seed = 1; seed <= seeds; seed++) {
    const id = delveId({ size, floors, floor, seed });
    const q = questById(id);
    const run = playQuest(id, kitFor(q.order), seed, maxRounds);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    deaths += run.state.heroes.filter((h) => !h.alive).length;
  }
  console.log(`${size} floor ${floor + 1}/${floors}: win ${((100 * wins) / seeds).toFixed(0)}%  rounds ${(rounds / Math.max(1, wins)).toFixed(1)}  deaths/run ${(deaths / seeds).toFixed(2)}  ${(performance.now() - t).toFixed(0)} ms`);
}
