// How the vale's quests and the ambushes on its roads go for the test bot (tests/bot.ts) with the kits
// of a company as far on: wins, heroes lost a run, falls a run (helped up or not), rounds.
// Usage: npx tsx scripts/dev/valeRun.ts [seeds=40] [level…] [--only=<part of an id or kind>]
// (no level: each quest's own, and ambushes at 1, 3, 6 and 9)
import { placeQuestId, type Wild, WILD_KINDS, wildId, WILDS } from '../../src/content/world/ids';
import { WORLD_QUESTS } from '../../src/content/world/quests';
import { kitFor, playQuest } from '../../tests/bot';

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only='))?.slice('--only='.length) ?? '';
const [n = 40, ...levels] = args.filter((a) => !a.startsWith('--')).map(Number);

interface Row {
  name: string;
  level: number;
  id(seed: number): string;
}
const rows: Row[] = [];
for (const q of WORLD_QUESTS.values()) if (!q.peaceful) for (const l of levels.length ? levels : [q.order]) if (l >= q.order) rows.push({ name: q.id, level: l, id: () => placeQuestId(q.id, l) });
// (a kind is every fifth seed: ids.ts wildKind)
const ofKind = (land: Wild, l: number, k: number) => (seed: number) => wildId(land, l, seed * WILD_KINDS.length + k);
for (const land of WILDS) WILD_KINDS.forEach((kind, k) => rows.push(...(levels.length ? levels : [1, 3, 6, 9]).map((level) => ({ name: `wild.${land}.${kind}`, level, id: ofKind(land, level, k) }))));

for (const { name, level, id } of rows.filter((r) => r.name.includes(only))) {
  let [won, lost, falls, rounds] = [0, 0, 0, 0];
  for (let seed = 1; seed <= n; seed++) {
    const { state } = playQuest(id(seed), kitFor(level, seed), seed);
    if (state.phase === 'won') won++;
    lost += state.heroes.filter((h) => !h.alive).length;
    falls += state.heroes.reduce((sum, h) => sum + (h.falls ?? 0), 0);
    rounds += state.round;
  }
  const avg = (x: number, d: number) => (x / n).toFixed(d);
  console.log(`${name.padEnd(20)} level ${level}  won ${String(Math.round((100 * won) / n)).padStart(3)}%  fallen ${avg(lost, 2)}  downs ${avg(falls, 2)}  rounds ${avg(rounds, 1)}`);
}
