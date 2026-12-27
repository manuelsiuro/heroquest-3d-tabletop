// Prints the bot's win rate and average rounds per quest.
// Usage: npx tsx scripts/winrates.ts [seeds=100] [questId|all] [none|good|other]: the last, what the company did in the vale (PASTS in content/world/echoes.ts)
import { QUESTS } from '../src/content/quests';
import { measureQuest } from '../bot/bot';
import { PASTS } from '../src/content/world/echoes';

const seeds = Number(process.argv[2] ?? 100);
const past = PASTS[(process.argv[4] ?? 'none') as keyof typeof PASTS];
if (!past) throw new Error(`No past ${process.argv[4]}: ${Object.keys(PASTS).join(', ')}`);
for (const q of QUESTS) {
  if (process.argv[3] && process.argv[3] !== 'all' && q.id !== process.argv[3]) continue;
  const t0 = Date.now();
  const r = measureQuest(q, seeds, past);
  console.log(
    `${q.id.padEnd(13)} win ${(100 * r.win).toFixed(0).padStart(3)}%  rounds ${r.rounds.toFixed(1).padStart(5)}  deaths/run ${r.deaths.toFixed(2)}  ${Date.now() - t0}ms`
  );
}
