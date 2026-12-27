// Prints the bot's win rate and average rounds per quest.
// Usage: npx tsx scripts/winrates.ts [seeds=100] [questId|all] [none|good|other] [--bonds]
// none, good, other: what the company did in the vale (PASTS in content/world/echoes.ts).
// --bonds: every pair of heroes at the last rank of their bond (content/bonds.ts).
import { BOND, PAIR_IDS } from '../src/content/bonds';
import { QUESTS } from '../src/content/quests';
import { questBonds } from '../src/engine/bonds';
import { measureQuest } from '../bot/bot';
import { PASTS } from '../src/content/world/echoes';

const args = process.argv.slice(2).filter((a) => a !== '--bonds');
const bonds = process.argv.includes('--bonds') ? questBonds({ points: Object.fromEntries(PAIR_IDS.map((p) => [p, Math.max(...BOND.ranks)])), told: {} }) : undefined;
const seeds = Number(args[0] ?? 100);
const facts = PASTS[(args[2] ?? 'none') as keyof typeof PASTS];
if (!facts) throw new Error(`No past ${args[2]}: ${Object.keys(PASTS).join(', ')}`);
for (const q of QUESTS) {
  if (args[1] && args[1] !== 'all' && q.id !== args[1]) continue;
  const t0 = Date.now();
  const r = measureQuest(q, seeds, { facts, bonds });
  console.log(
    `${q.id.padEnd(13)} win ${(100 * r.win).toFixed(0).padStart(3)}%  rounds ${r.rounds.toFixed(1).padStart(5)}  deaths/run ${r.deaths.toFixed(2)}  ${Date.now() - t0}ms`
  );
}
