// Whole delve runs played by the bot, floor after floor with the company carried down the stair
// (finishQuest), as a player would: the win rate per floor and the levels the heroes reach.
// Usage: npx tsx scripts/dev/delveRun.ts [size=vast] [floors=3] [seeds=10] [maxRounds=80]
import { questById } from '../../src/content/quests';
import { delveId, type DelveSize } from '../../src/content/delve/spec';
import { finishQuest, newCampaign } from '../../src/engine/campaign';
import { kitFor, playQuest } from '../../tests/bot';

const size = (process.argv[2] ?? 'vast') as DelveSize;
const floors = Number(process.argv[3] ?? 3);
const seeds = Number(process.argv[4] ?? 10);
const maxRounds = Number(process.argv[5] ?? 80);
const reached = Array.from({ length: floors }, () => ({ runs: 0, wins: 0, levels: [] as number[], xp: [] as number[] }));
for (let seed = 1; seed <= seeds; seed++) {
  let c = { ...newCampaign(), party: kitFor(questById(delveId({ size, floors, floor: 0, seed })).order) };
  const line: string[] = [];
  for (let floor = 0; floor < floors; floor++) {
    const id = delveId({ size, floors, floor, seed });
    const end = playQuest(id, c.party, seed, maxRounds).state;
    const r = reached[floor];
    r.runs++;
    for (const h of end.heroes) {
      r.levels.push(h.growth!.level);
      r.xp.push(h.growth!.xp);
    }
    line.push(`${end.phase === 'won' ? 'W' : 'L'}[${end.heroes.map((h) => `${h.growth!.level}:${h.growth!.picks.join('/')}`).join(' ')}]`);
    if (end.phase !== 'won') break;
    r.wins++;
    c = finishQuest(c, end, questById(id).reward);
  }
  console.log(`seed ${seed}: ${line.join('  ')}`);
}
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
reached.forEach((r, i) =>
  console.log(
    `${size} floor ${i + 1}/${floors}: played ${r.runs}, won ${r.wins}  level at the end ${avg(r.levels).toFixed(1)} (max ${Math.max(0, ...r.levels)})  xp ${avg(r.xp).toFixed(0)}`,
  ),
);
