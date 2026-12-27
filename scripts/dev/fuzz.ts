// The long run of the random player (bot/fuzz.ts): any legal action, game after game, and what must
// hold after each. Usage: npm run fuzz -- [games=400] [first=1] [steps=1500]
import { fuzz, fuzzGame } from '../../bot/fuzz';
import { mendGame, soundGame } from '../../src/game/saveCheck';

const [games = 400, first = 1, steps = 1500] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number);
const done: Record<string, number> = {};
const ends: Record<string, number> = {};
let [total, failed] = [0, 0];
for (let n = first; n < first + games; n++) {
  const g = fuzzGame(n);
  const r = fuzz(g, steps, (s) => (soundGame(s) ? mendGame(s) : null));
  total += r.steps;
  for (const [k, v] of Object.entries(r.done)) done[k] = (done[k] ?? 0) + v;
  ends[r.end.phase] = (ends[r.end.phase] ?? 0) + 1;
  if (!r.flaw) continue;
  failed++;
  console.log(`game ${n} ${g.questId} step ${r.steps} round ${r.end.round}\n  ${r.flaw}`);
}
console.log(`${games} games, ${total} actions, ${failed} with a flaw`, ends);
console.log(done);
if (failed) process.exitCode = 1;
