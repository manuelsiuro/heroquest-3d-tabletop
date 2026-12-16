// Prints the bot's win rate and average rounds per quest.
// Usage: npx tsx scripts/winrates.ts [seeds=100] [questId]
import { QUESTS } from '../src/content/quests';
import { kitFor, playQuest } from '../tests/bot';

const seeds = Number(process.argv[2] ?? 100);
for (const q of QUESTS) {
  if (process.argv[3] && q.id !== process.argv[3]) continue;
  let wins = 0;
  let rounds = 0;
  let deaths = 0;
  const t0 = Date.now();
  for (let seed = 1; seed <= seeds; seed++) {
    const run = playQuest(q.id, kitFor(q.order), seed);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    deaths += run.state.heroes.filter((h) => !h.alive).length;
  }
  console.log(
    `${q.id.padEnd(13)} win ${((100 * wins) / seeds).toFixed(0).padStart(3)}%  rounds ${(rounds / Math.max(1, wins)).toFixed(1).padStart(5)}  deaths/run ${(deaths / seeds).toFixed(2)}  ${Date.now() - t0}ms`
  );
}
