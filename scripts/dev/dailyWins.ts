// How the bot fares in the daily vaults of the next n days (default 20).
// Usage: npx tsx scripts/dev/dailyWins.ts [days]
import { questById } from '../../src/content/quests';
import { dailyOf, dailyScore, dayOf } from '../../src/engine/daily';
import { createGame } from '../../src/engine/state';
import { newTally, tally } from '../../src/engine/tally';
import { heroTurn } from '../../bot/turn';
import type { BotRun } from '../../bot/run';

const n = Number(process.argv[2] ?? 20);
let wins = 0;
for (let i = 0; i < n; i++) {
  const d = dailyOf(dayOf(new Date(Date.now() + i * 86_400_000)));
  const run: BotRun = { state: createGame(questById(d.questId), d.party, d.seed, { mutators: d.mutators }), events: [], actions: [] };
  while (run.state.phase === 'heroes' && run.state.round < 60) heroTurn(run);
  const tl = newTally();
  tally(tl, run.events, run.state);
  const felled = Object.values(tl.felled).reduce((a, k) => a + k, 0);
  const falls = Object.values(tl.heroes).reduce((a, h) => a + h.falls, 0);
  const gold = run.state.heroes.reduce((a, h) => a + h.gold, 0);
  if (run.state.phase === 'won') wins++;
  console.log(d.day, d.mutators[0].padEnd(14), run.state.phase.padEnd(6), `rounds ${run.state.round}  falls ${falls}  foes ${felled}  gold ${gold}  score ${dailyScore(run.state, felled, gold, falls)}`);
}
console.log(`won ${wins} of ${n}`);
