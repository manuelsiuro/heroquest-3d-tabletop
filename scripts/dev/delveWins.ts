// The bot's win rate on delve floors (each floor alone, with the kit of a company at its depth), and
// its side quests: how many the floors offered, how many it did and how many failed (a floor lost
// leaves its side quests open), in all and by kind. A run neither won nor lost ran out of rounds.
// Usage: npx tsx scripts/dev/delveWins.ts [size=long] [floors=3] [seeds=10] [maxRounds=80]
import { questById } from '../../src/content/quests';
import { delveId, type DelveSize } from '../../src/content/delve/spec';
import { SIDEQUEST_KINDS, type SidequestKind } from '../../src/engine/types';
import { kitFor, playQuest } from '../../tests/bot';

const size = (process.argv[2] ?? 'long') as DelveSize;
const floors = Number(process.argv[3] ?? 3);
const seeds = Number(process.argv[4] ?? 10);
const maxRounds = Number(process.argv[5] ?? 80);
type Tally = { offered: number; done: number; failed: number };
const tally = (): Tally => ({ offered: 0, done: 0, failed: 0 });
const total = tally();
const totalKinds = Object.fromEntries(SIDEQUEST_KINDS.map((k) => [k, tally()])) as Record<SidequestKind, Tally>;
const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(0)}%` : '-');
const line = (t: Tally) => `offered ${t.offered}, done ${t.done} (${pct(t.done, t.offered)}), failed ${t.failed}, open ${t.offered - t.done - t.failed}`;
const byKind = (k: Record<SidequestKind, Tally>) =>
  SIDEQUEST_KINDS.filter((kind) => k[kind].offered)
    .map((kind) => `${kind} ${k[kind].done}/${k[kind].offered}`)
    .join('  ');
let allWins = 0;
for (let floor = 0; floor < floors; floor++) {
  let wins = 0;
  let rounds = 0;
  let deaths = 0;
  let lost = 0;
  const side = tally();
  const kinds = Object.fromEntries(SIDEQUEST_KINDS.map((k) => [k, tally()])) as Record<SidequestKind, Tally>;
  const t = performance.now();
  for (let seed = 1; seed <= seeds; seed++) {
    const id = delveId({ size, floors, floor, seed });
    const q = questById(id);
    const run = playQuest(id, kitFor(q.order, seed), seed, maxRounds);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    if (run.state.phase === 'lost') lost++;
    deaths += run.state.heroes.filter((h) => !h.alive).length;
    for (const st of run.state.sidequests ?? []) {
      const kind = q.sidequests!.find((d) => d.id === st.id)!.kind;
      for (const tl of [side, kinds[kind], total, totalKinds[kind]]) {
        tl.offered++;
        if (st.status === 'done') tl.done++;
        if (st.status === 'failed') tl.failed++;
      }
    }
  }
  allWins += wins;
  console.log(
    `${size} floor ${floor + 1}/${floors}: win ${((100 * wins) / seeds).toFixed(0)}% (lost ${lost}, out of rounds ${seeds - wins - lost})  rounds ${(rounds / Math.max(1, wins)).toFixed(1)}  deaths/run ${(deaths / seeds).toFixed(2)}  ${(performance.now() - t).toFixed(0)} ms`,
  );
  console.log(`  side quests: ${line(side)}${side.offered ? `  [${byKind(kinds)}]` : ''}`);
}
console.log(`${size} all floors: win ${pct(allWins, floors * seeds)}  side quests ${line(total)}${total.offered ? `  [${byKind(totalKinds)}]` : ''}`);
