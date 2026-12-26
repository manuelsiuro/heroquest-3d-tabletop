// How the vale's quests go for the test bot (tests/bot.ts) with the kits of a company as far on.
// Usage: npx tsx scripts/dev/valeRun.ts [seeds=40] [level…]   (no level: each quest's own)
import { WORLD_QUESTS } from '../../src/content/world/quests';
import { placeQuestId, wildId, WILDS } from '../../src/content/world/ids';
import { kitFor, playQuest } from '../../tests/bot';

const n = Number(process.argv[2] ?? 40);
const levels = process.argv.slice(3).map(Number);
const rows: Array<[string, (seed: number) => string, number]> = [];
for (const q of WORLD_QUESTS.values()) if (!q.peaceful) for (const l of levels.length ? levels : [q.order]) if (l >= q.order) rows.push([q.id, () => placeQuestId(q.id, l), l]);
for (const land of WILDS) for (const l of levels.length ? levels : [1, 3, 6, 9]) rows.push([`wild.${land}`, (seed) => wildId(land, l, seed), l]);
for (const [name, id, level] of rows) {
  let won = 0;
  let deaths = 0;
  let rounds = 0;
  for (let seed = 1; seed <= n; seed++) {
    const { state } = playQuest(id(seed), kitFor(level, seed), seed);
    if (state.phase === 'won') won++;
    deaths += state.heroes.filter((h) => !h.alive).length;
    rounds += state.round;
  }
  console.log(`${name.padEnd(14)} level ${level}  won ${String(Math.round((100 * won) / n)).padStart(3)}%  fallen ${(deaths / n).toFixed(2)}  rounds ${(rounds / n).toFixed(1)}`);
}
