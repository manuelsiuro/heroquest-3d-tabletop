// Whole delve runs played by the bot, floor after floor with the company carried down the stair
// (finishQuest) and the peddler visited there, as a player would. The company is one that has won
// the campaign's first `won` quests (tests/kits.json; 10: all of them).
// Usage: npx tsx scripts/dev/delveRun.ts [size=long] [floors=3] [runs=12] [won=3] [maxRounds=90, 220 on bigger floors]
import { questDepth } from '../../src/content/depth';
import { questById, QUESTS } from '../../src/content/quests';
import { delveId, type DelveSize } from '../../src/content/delve/spec';
import { finishQuest, newCampaign, pendingOffer, type Campaign } from '../../src/engine/campaign';
import { kitFor, playQuest } from '../../tests/bot';
import { campTurn, findsOf, noLog } from '../../tests/botCamp';

const size = (process.argv[2] ?? 'long') as DelveSize;
const floors = Number(process.argv[3] ?? 3);
const runs = Number(process.argv[4] ?? 12);
const won = Number(process.argv[5] ?? 3);
const maxRounds = Number(process.argv[6] ?? (size === 'long' ? 90 : 220));
const rows = Array.from({ length: floors }, () => ({ runs: 0, wins: 0, slow: 0, rounds: 0, deaths: 0, level: 0, finds: 0 }));
const purse = (c: Campaign) => c.party.reduce((n, h) => n + h.gold, 0);
let gold = 0;
for (let seed = 1; seed <= runs; seed++) {
  let c: Campaign = { ...newCampaign(), started: seed, completed: QUESTS.slice(0, won).map((q) => q.id), party: kitFor(won, seed) };
  const before = purse(c);
  for (let floor = 0; floor < floors; floor++) {
    const q = questById(delveId({ size, floors, floor, seed }));
    const end = playQuest(q.id, c.party, seed, maxRounds).state;
    const r = rows[floor];
    r.runs++;
    r.rounds += end.round;
    r.deaths += end.heroes.filter((h) => !h.alive).length;
    r.level += end.heroes.reduce((n, h) => n + h.growth!.level, 0) / end.heroes.length;
    if (end.phase === 'heroes') r.slow++;
    if (end.phase !== 'won') break;
    r.wins++;
    const had = findsOf(c.party).all.length;
    c = finishQuest(c, end, q.reward, pendingOffer(end)?.options[0]);
    r.finds += findsOf(c.party).all.length - had;
    if (floor === floors - 1) gold += purse(c) - before;
    else c = campTurn(c, noLog(), { traders: ['peddler'], depth: questDepth(questById(delveId({ size, floors, floor: floor + 1, seed }))), forge: false });
  }
}
const f = (x: number, of: number, digits = 1) => (of ? (x / of).toFixed(digits) : '-');
rows.forEach((r, i) =>
  console.log(
    `${size} floor ${i + 1}/${floors} after ${won} quests: played ${r.runs}, won ${r.wins} (out of rounds ${r.slow})  rounds ${f(r.rounds, r.runs)}  deaths ${f(r.deaths, r.runs, 2)}  level ${f(r.level, r.runs)}  finds ${f(r.finds, r.wins)}`,
  ),
);
const done = rows[floors - 1].wins;
console.log(`whole delves won ${done} of ${runs} (${((100 * done) / runs).toFixed(0)}%), gold brought back ${f(gold, done, 0)}`);
