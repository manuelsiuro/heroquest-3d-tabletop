// Prints the bot's win rate and average rounds per quest.
// Usage: npx tsx scripts/winrates.ts [seeds=100] [questId]
import { QUESTS } from '../src/content/quests';
import { measureQuest } from '../tests/bot';

const seeds = Number(process.argv[2] ?? 100);
for (const q of QUESTS) {
  if (process.argv[3] && q.id !== process.argv[3]) continue;
  const t0 = Date.now();
  const r = measureQuest(q, seeds);
  console.log(
    `${q.id.padEnd(13)} win ${(100 * r.win).toFixed(0).padStart(3)}%  rounds ${r.rounds.toFixed(1).padStart(5)}  deaths/run ${r.deaths.toFixed(2)}  ${Date.now() - t0}ms`
  );
}
